/**
 * Per-agent detector for model-direct repeat calls. It enriches post-execute decisions
 * with logged model context; S2 can opt into a bounded read-only no-progress stop. Configuration
 * and chain semantics live in the package README; rationale lives in the
 * repeat-tool-reminder Agent Note.
 * @module @deepseek-ai/dsh-repeat-tool-reminder
 */

import { createHash } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { Agent, PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { ContextFormed } from '@deepseek-ai/dsh-llm'
declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'repeat-tool-reminder': { kind: 'repeat-tool-reminder' } & ContextFormed
  }
}

import type { MessageSource } from '@deepseek-ai/dsh-llm'
import type { UserMessage } from '@deepseek-ai/dsh-session'
import type { PostToolDecision, ToolExecution } from '@deepseek-ai/dsh-tools'

export const name = 'repeat-tool-reminder'

/**
 * Plugin config, validated by the same-named schemastery schema plus the
 * load-time checks in `apply` (misconfiguration fails loud: an empty
 * `thresholds` list, a non-integer, a value below 2, or a duplicate throws at
 * plugin load, never a silent fall-back). `include`/`exclude` entries are
 * `*`-wildcard predicates over tool names at call time, not references to
 * registry entries — a pattern matching no currently registered tool is valid
 * (`exclude: [mcp_*]` must stay legal in a deployment that loads no MCP tools).
 */
export interface Config {
  /** Consecutive-repeat counts that trigger a reminder (default `[3, 5, 8]`). */
  thresholds?: number[]
  /** Opt-in hard stop after identical read-only results between user instructions; 0 disables. */
  noProgressLimit?: number
  /** Tool-name patterns to track; empty means every tool is tracked. */
  include?: string[]
  /** Tool-name patterns transparent to the chain (neither count nor reset). */
  exclude?: string[]
  /**
   * Maximum characters of canonical arguments quoted in the DETAILED reminder
   * (default 500). Large payloads (a `write` body, a long command) would
   * otherwise ride into the next request unbounded — precisely in a loop
   * scenario; the cap bounds the reminder, never the detection (the chain key
   * always compares the FULL canonical string).
   */
  argumentsPreviewChars?: number
}

export const Config: z<Config> = z.object({
  thresholds: z.array(z.number()).default([3, 5, 8]),
  noProgressLimit: z.number().default(0),
  include: z.array(z.string()).default([]),
  exclude: z.array(z.string()).default([]),
  argumentsPreviewChars: z.number().default(500),
})

/**
 * The `{kind:'repeat-tool-reminder'}` producer source stamped on every reminder
 * this guard injects — the label is load-bearing (an unlabeled context would
 * render as a user prompt in derived history).
 */
const REMINDER_SOURCE: MessageSource = { kind: 'repeat-tool-reminder' }

/**
 * The gentle first-threshold reminder. Keyed to `thresholds[0]`, not a literal
 * count, so a custom first threshold keeps the gentle-then-detailed escalation.
 */
const GENTLE_REMINDER =
  'You are repeating the exact same tool call with identical arguments. '
  + 'Carefully analyze the previous result before calling again: if the task is '
  + 'not complete, try a different approach or different arguments instead of '
  + 'repeating the call.'

/** The detailed later-threshold reminder naming the tool, the run length, and the canonical arguments. */
function detailedReminder(toolName: string, count: number, canonicalArguments: string): string {
  return 'Repeated tool call detected:\n'
    + `- tool: ${toolName}\n`
    + `- consecutive_calls: ${count}\n`
    + `- arguments: ${canonicalArguments}\n`
    + 'The repeated calls are not making progress. Do not call this tool with '
    + 'these exact arguments again. Inspect the latest result and choose a '
    + 'different action, different arguments, or finish the task if enough '
    + 'evidence has been gathered.'
}

/**
 * Deep key-sort of a parsed-JSON value so two argument objects that differ
 * only in property order canonicalize identically. Arguments reach the guard
 * as the loop's `JSON.parse` output (or its raw-string fallback for malformed
 * argument JSON), so JSON's value domain is the whole input domain — no
 * bigint, cycle, or `undefined` handling exists because no input path can
 * produce them.
 */
function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonValue)
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(record).sort()) {
      sorted[key] = sortJsonValue(record[key])
    }
    return sorted
  }
  return value
}

/** Canonical string form of a call's arguments: deep key-sort, then stringify. */
function canonicalize(argumentsValue: unknown): string {
  return JSON.stringify(sortJsonValue(argumentsValue))
}

/** Compile one `*`-wildcard pattern to an anchored RegExp (every other regex metacharacter is matched literally). */
function wildcardToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[|\\{}()[\]^$+?.]/g, String.raw`\$&`)
  return new RegExp(`^${escaped.replaceAll('*', '.*')}$`)
}

/**
 * Head-truncate the canonical arguments for quoting in the detailed reminder,
 * marking how much was omitted. Bounds only the model-visible text — the
 * chain key always uses the full canonical string.
 */
function previewArguments(canonical: string, cap: number): string {
  if (canonical.length <= cap) return canonical
  return `${canonical.slice(0, cap)}… (+${canonical.length - cap} more chars)`
}

/**
 * Validate `thresholds` per the fail-loud contract and return them sorted
 * ascending (the escalation rule reads `thresholds[0]` as the gentle tier, so
 * order is normalized here, once).
 */
function validateThresholds(values: number[]): number[] {
  if (values.length === 0) {
    throw new Error('repeat-tool-reminder: `thresholds` must not be empty')
  }
  for (const value of values) {
    if (!Number.isInteger(value) || value < 2) {
      throw new Error(`repeat-tool-reminder: invalid threshold ${value} — every threshold must be an integer >= 2`)
    }
  }
  if (new Set(values).size !== values.length) {
    throw new Error('repeat-tool-reminder: `thresholds` must not contain duplicates')
  }
  return [...values].sort((a, b) => a - b)
}

/** One agent's consecutive-repeat chain: the last tracked call's identity key and its run length. */
interface Chain {
  key: string
  count: number
}

/** Detect costly discovery patterns without changing or blocking shell commands. */
export function inefficientDiscovery(command: unknown): boolean {
  if (typeof command !== 'string' || !/^find\s+/.test(command.trim())) return false
  // Explicit traversal pruning is evidence of a deliberate search strategy.
  if (/(?:^|\s)-prune(?:\s|$)/.test(command)) return false
  // Filtering dependencies after traversal does not avoid the expensive walk.
  const postFilter = /\|\s*grep\s+-v\b[^\n]*(?:node_modules|\.venv|\.runtime|\.git|\.next)/.test(command)
  const broadRoot = /^find\s+(?:~\/dev|\/home\/[^/\s]+\/dev)(?:\s|$)/.test(command.trim())
  const unlimited = !/(?:^|\s)-maxdepth\s+\d+/.test(command)
  return postFilter || (broadRoot && unlimited)
}

export function apply(ctx: Context, config: Config): void {
  // schemastery's .default() guarantees the fields are set after validation.
  const thresholds = validateThresholds(config.thresholds as number[])
  const thresholdSet = new Set(thresholds)
  const includePatterns = (config.include as string[]).map(wildcardToRegExp)
  const excludePatterns = (config.exclude as string[]).map(wildcardToRegExp)
  const argumentsPreviewChars = config.argumentsPreviewChars as number
  if (!Number.isInteger(argumentsPreviewChars) || argumentsPreviewChars < 1) {
    throw new Error(`repeat-tool-reminder: invalid argumentsPreviewChars ${argumentsPreviewChars} — must be an integer >= 1`)
  }

  const chains = new WeakMap<Agent, Chain>()
  const noProgressLimit = config.noProgressLimit ?? 0
  if (!Number.isInteger(noProgressLimit) || (noProgressLimit !== 0 && noProgressLimit < 2)) {
    throw new Error('repeat-tool-reminder: noProgressLimit must be 0 or an integer >= 2')
  }
  const histories = new WeakMap<Agent, Map<string, { digest: string; count: number }>>()
  const stopped = new WeakMap<Agent, string>()
  const discoveryAdvised = new WeakSet<Agent>()
  const routeKey = (agent: Agent) => JSON.stringify(agent.model.current() ?? null)
  const digest = (value: string) => createHash('sha256').update(value).digest('hex')

  // Restrict the hard stop to native read/search calls and plain read-only find.
  // No general bash replay, write suppression, or polling/remote tool restrictions.
  function isNoProgressCandidate(exec: ToolExecution): boolean {
    if (['read', 'glob', 'grep'].includes(exec.name)) return true
    if (exec.name !== 'bash' || !exec.arguments || typeof exec.arguments !== 'object') return false
    const command = (exec.arguments as { command?: unknown }).command
    return typeof command === 'string' && /^find +[A-Za-z0-9_./~-]/.test(command)
      && !/[;&|<>$]/.test(command)
      && ![10, 13, 96].some(code => command.includes(String.fromCharCode(code)))
      && !/-(?:delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)(?:\s|$)/.test(command)
  }
  function observeProgress(exec: ToolExecution, result: readonly unknown[]): boolean {
    if (!noProgressLimit || !exec.agent || exec.parent !== undefined || !tracked(exec.name) || !isNoProgressCandidate(exec)) return false
    const agent = exec.agent
    let history = histories.get(agent)
    if (!history) { history = new Map(); histories.set(agent, history) }
    const key = digest(JSON.stringify([exec.name, canonicalize(exec.arguments)]))
    const fingerprint = digest(canonicalize(result))
    const previous = history.get(key)
    const count = previous?.digest === fingerprint ? previous.count + 1 : 1
    history.delete(key)
    history.set(key, { digest: fingerprint, count })
    if (history.size > 256) {
      const oldest = history.keys().next().value
      if (oldest !== undefined) history.delete(oldest)
    }
    if (count < noProgressLimit) return false
    stopped.set(agent, routeKey(agent))
    return true
  }


  /** Whether a tool participates in the chain (untracked calls are transparent: they neither count nor reset). */
  function tracked(toolName: string): boolean {
    if (includePatterns.length > 0 && !includePatterns.some(pattern => pattern.test(toolName))) return false
    return !excludePatterns.some(pattern => pattern.test(toolName))
  }

  /**
   * Advance the calling agent's chain for one model-direct attempt and return
   * the reminder at a configured threshold. Nested executions neither count nor reset.
   * Counting happens here — in post-execute — because denied calls also flow
   * through this waterfall (`ToolRuntime.execute` routes a deny through the
   * same pipeline), and a model hammering a denied call is exactly the loop
   * worth breaking.
   */
  function observe(exec: ToolExecution): UserMessage | undefined {
    if (!exec.agent || exec.parent !== undefined) return undefined
    if (!tracked(exec.name)) return undefined
    const canonical = canonicalize(exec.arguments)
    const key = JSON.stringify([exec.name, canonical])
    const chain = chains.get(exec.agent)
    const count = chain !== undefined && chain.key === key ? chain.count + 1 : 1
    chains.set(exec.agent, { key, count })
    if (!thresholdSet.has(count)) return undefined
    const text = count === thresholds[0]
      ? GENTLE_REMINDER
      : detailedReminder(exec.name, count, previewArguments(canonical, argumentsPreviewChars))
    return createUserMessage({
      content: [{ type: 'text', text }],
      source: { ...REMINDER_SOURCE, form: 'notice', summary: `${exec.name} × ${count}` },
    })
  }

  // Observe-and-enrich by default; optional S2 no-progress policy blocks after a read result. Count first (state advances regardless of
  // the downstream outcome), DELEGATE so a later listener can still block or
  // replace, then fold the reminder onto whatever came back — additionalContexts
  // rides both decision variants, so a blocked call still gets the nudge.
  ctx.on('tools/post-execute', async (exec, _result, next): Promise<PostToolDecision> => {
    const reminder = observe(exec)
    const downstream = await next()
    const discovery = noProgressLimit > 0 && exec.agent && exec.parent === undefined
      && tracked(exec.name) && exec.name === 'bash' && !discoveryAdvised.has(exec.agent)
      && inefficientDiscovery((exec.arguments as { command?: unknown } | undefined)?.command)
    if (discovery && exec.agent) discoveryAdvised.add(exec.agent)
    const advice = discovery ? createUserMessage({
      content: [{ type: 'text', text: 'Search efficiency: a broad find or post-traversal dependency filter was used. Reuse its results; narrow the next search to the actual project or known manifest. If appropriate, prune irrelevant dependency/cache/generated directories during traversal with find -prune, or use targeted native glob/grep. Do not repeat overlapping broad searches merely with changed patterns. Exhaustive discovery remains available when needed.' }],
      source: { ...REMINDER_SOURCE, form: 'notice', summary: 'Targeted discovery' },
    }) : undefined
    if (observeProgress(exec, _result.content)) {
      return {
        kind: 'block',
        info: { name: 'S2NoProgress', code: 'S2_NO_PROGRESS' },
        feedback: [{ type: 'text', text: 'S2 no-progress circuit breaker: repeated identical read/search results. Turn blocked before the next model request; resume with a different approach.' }],
        ...downstream.additionalContexts === undefined ? {} : { additionalContexts: downstream.additionalContexts },
      }
    }
    if (!reminder && !advice) return downstream
    return {
      ...downstream,
      additionalContexts: [ ...(reminder ? [reminder] : []), ...(advice ? [advice] : []), ...downstream.additionalContexts ?? [] ],
    }
  })

  // A user interjection changes the context; repetition across it is not a
  // loop. Pure reset hook: always delegates (attaching nothing, vetoing
  // nothing).
  ctx.on('agent/pre-step', ({ agent, messages }, next): Promise<PreStepDecision> => {
    if (messages.some(message => message.source.kind === 'user')) {
      chains.delete(agent)
      histories.delete(agent)
      stopped.delete(agent)
      discoveryAdvised.delete(agent)
    }
    const blockedRoute = stopped.get(agent)
    if (blockedRoute !== undefined) {
      if (blockedRoute === routeKey(agent)) return Promise.resolve({ kind: 'reject' })
      // An explicit model-selection change is a new approach; do not trap it.
      stopped.delete(agent)
      histories.delete(agent)
      chains.delete(agent)
    }
    return next()
  })
}
