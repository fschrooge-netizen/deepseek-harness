/**
 * Output-limit termination handling and checkpoint-based continuation.
 *
 * @module @deepseek-ai/dsh-reasoning-recovery
 *
 * This package provides:
 * - Detection of max-tokens termination during assistant stream processing
 * - Extraction of tool-call markup that may have been emitted as text when hitting token limits
 * - Checkpoint-based continuation mechanism for interrupted turns
 *
 * @example
 * ```typescript
 * import { parseToolCallFromText, extractTextFromChunks } from '@deepseek-ai/dsh-reasoning-recovery'
 *
 * const result = parseToolCallFromText('```tool\n{"name": "bash", "arguments": {"cmd": "ls"}}\n```')
 * if (result.valid && result.toolCall) {
 *   console.log('Parsed tool call:', result.toolCall.name)
 * }
 * ```
 */

export type { MalformedToolCall, ToolCallParseResult, TurnCheckpoint, MaxTokensAction, MaxTokensEventData, MalformedToolCallEventData, PluginConfig, Config } from './types.ts'

// Re-export recovery functions
export { extractTextFromChunks, parseToolCallFromText, validateToolCallMarkup, detectTruncatedToolCall, createTurnCheckpoint, hasToolCallBlocks, type ValidateToolCallMarkupResult } from './recovery.ts'

// Plugin exports
export { name, inject, DefaultConfig } from './plugin.ts'

// Re-export apply function for Cordis plugin discovery
export { apply } from './plugin.ts'

// Default export for Cordis plugin discovery
export { apply as default } from './plugin.ts'
