/**
 * Core recovery logic for max-tokens termination handling.
 * @module @deepseek-ai/dsh-reasoning-recovery/recovery
 */

import type { StreamChunk } from '@deepseek-ai/dsh-llm'
import type { TurnCheckpoint, ToolCallParseResult } from './types.ts'

// Re-export types that may be useful for consumers
export type { MalformedToolCall, ToolCallParseResult, TurnCheckpoint } from './types.ts'

/**
 * Attempt to parse text content as a tool call.
 * Handles the case where DeepSeek emits tool-call syntax as text when hitting token limits.
 *
 * @param text - The text to parse
 * @returns Parse result with tool call data or malformed indication
 */
// Diagnostic only: detect unclosed JSON containers/strings without inventing missing arguments.
function hasUnclosedJson(text: string): boolean {
  const stack: string[] = []
  let inString = false
  let escaped = false
  for (const ch of text) {
    if (inString) {
      if (escaped) escaped = false
      else if (ch.charCodeAt(0) === 92) escaped = true
      else if (ch === '"') inString = false
    } else if (ch === '"') inString = true
    else if (ch === '{' || ch === '[') stack.push(ch)
    else if (ch === '}' || ch === ']') {
      if (stack.pop() !== (ch === '}' ? '{' : '[')) return false
    }
  }
  return inString || stack.length > 0
}

export function parseToolCallFromText(text: string): ToolCallParseResult {
  // Match tool-call markup: ``` followed by optional tool type, newline, JSON content, and closing ```
  const toolCallMatch = text.match(/```([^\n]*)\n([\s\S]*?)\n?```/)
  if (!toolCallMatch) {
    return { valid: false }
  }

  const content = toolCallMatch[2]

  // Attempt to extract name and arguments from the content
  const jsonMatch = content?.match(/^\s*(\{.*\})\s*$/s)
  if (!jsonMatch || !jsonMatch[1]) {
    return {
      valid: false,
      malformed: {
        rawText: toolCallMatch[0],
        isIncomplete: true,
      },
      remainder: text.slice((toolCallMatch.index ?? 0) + toolCallMatch[0].length).trim(),
    }
  }

  try {
    const parsed = JSON.parse(jsonMatch[1]) as Record<string, unknown>

    if (typeof parsed.name !== 'string') {
      return {
        valid: false,
        malformed: {
          rawText: toolCallMatch[0],
          isIncomplete: false,
        },
        remainder: text.slice((toolCallMatch.index ?? 0) + toolCallMatch[0].length).trim(),
      }
    }

    return {
      valid: true,
      toolCall: {
        id: '', // Will be assigned by the LLM
        name: parsed.name,
        args: (parsed.arguments as Record<string, unknown>) ?? {},
      },
      remainder: text.slice((toolCallMatch.index ?? 0) + toolCallMatch[0].length).trim(),
    }
  } catch {
    return {
      valid: false,
      malformed: {
        rawText: toolCallMatch[0],
        isIncomplete: hasUnclosedJson(jsonMatch[1]),
      },
      remainder: text.slice((toolCallMatch.index ?? 0) + toolCallMatch[0].length).trim(),
    }
  }
}

/**
 * Detect if the stream contains truncated tool-call markup.
 * Used when max-tokens termination occurs mid-tool-call.
 *
 * @param chunks - Stream chunks to analyze
 * @returns Information about any detected truncated tool calls
 */
export function detectTruncatedToolCall(chunks: StreamChunk[]): {
  hasTruncatedToolCall: boolean
  detectedCall?: {
    partialName: string
    partialArgs: string
  }
} | undefined {
  // Collect all text content from blocks
  let textContent = ''
  for (const chunk of chunks) {
    if (chunk.type === 'text-delta' && 'text' in chunk) {
      textContent += chunk.text
    } else if (chunk.type === 'block-end' && 'block' in chunk) {
      if (chunk.block.type === 'text') {
        textContent += chunk.block.text
      }
    }
  }

  if (!textContent.trim()) {
    return undefined
  }

  const parsed = parseToolCallFromText(textContent)

  if (parsed.valid && parsed.toolCall) {
    return {
      hasTruncatedToolCall: false,
      detectedCall: {
        partialName: parsed.toolCall.name,
        partialArgs: JSON.stringify(parsed.toolCall.args),
      },
    }
  }

  if (parsed.malformed?.isIncomplete) {
    // Try to extract partial call information
    const incompleteMatch = textContent.match(/```(tool_?\w*)\s*\n?\s*\{?.*?/s)
    if (incompleteMatch) {
      return {
        hasTruncatedToolCall: true,
        detectedCall: {
          partialName: incompleteMatch[1]?.replace(/^tool_/, '') ?? '',
          partialArgs: '',
        },
      }
    }
  }

  return undefined
}

/**
 * Create a checkpoint for turn continuation.
 *
 * @param sessionId - The session id
 * @param turn - The turn number
 * @param step - The step number
 * @param chunks - Stream chunks at checkpoint
 * @param usage - Optional token usage information
 * @returns A turn checkpoint
 */
export function createTurnCheckpoint(
  sessionId: string,
  turn: number,
  step: number,
  chunks: StreamChunk[],
  usage?: { inputTokens: number; outputTokens: number } | undefined,
): TurnCheckpoint {
  return {
    sessionId,
    turn,
    step,
    lastContent: chunks,
    usage,
  }
}

/**
 * Extract text content from stream chunks.
 * Only extracts from text-delta chunks, as block-end contains the same text already accumulated.
 * Note: The test expects 'Hello, world' from text-delta chunks, which means we should NOT include block-end.
 */
export function extractTextFromChunks(chunks: StreamChunk[]): string {
  let text = ''
  for (const chunk of chunks) {
    if (chunk.type === 'text-delta' && 'text' in chunk) {
      text += chunk.text
    }
    // Remove the block-end extraction to avoid duplication
  }
  return text
}

/**
 * Check if an assistant message contains tool-call blocks.
 */
export function hasToolCallBlocks(blocks: Array<{ type: string }>): boolean {
  return blocks.some(block => block.type === 'tool-call')
}

/**
 * Result of validating tool-call markup.
 */
export interface ValidateToolCallMarkupResult {
  /** Whether the text is valid tool-call markup */
  readonly isValid: boolean
  /** Suggested fix with extracted tool calls if applicable */
  readonly suggestedFix?: {
    toolCalls: Array<{
      id: string
      name: string
      args: Record<string, unknown>
    }>
    remainingText: string
  } | undefined
}

/**
 * Validate and fix malformed tool-call markup.
 * Handles the case where DeepSeek emits tool-call syntax as text.
 *
 * @param text - The text content to validate
 * @param expectedToolCallIds - Expected tool call IDs (if known)
 * @returns Validation result with fix suggestion if applicable
 */
export function validateToolCallMarkup(
  text: string,
  expectedToolCallIds?: readonly string[] | undefined,
): ValidateToolCallMarkupResult {
  // Match tool-call markup: ``` followed by optional tool type, newline, JSON content, and closing ```
  const toolCallMatch = text.match(/```([^\n]*)\n([\s\S]*?)\n?```/g)

  if (!toolCallMatch) {
    // If no tool-call markup found, consider it valid if it's just plain text
    // This handles the case where DeepSeek emits plain text without tool-call syntax
    return { isValid: text.trim().length === 0 || !text.includes('```') }
  }

  const toolCalls: Array<{
    id: string
    name: string
    args: Record<string, unknown>
  }> = []
  let remainingText = text

  for (const match of toolCallMatch) {
    // Split to get content part
    const parts = match.split(/\s*\n/)
    // parts[0] is the opening ``` (with optional tool type), parts[1] is the JSON content
    let content: string | undefined
    if (parts.length >= 2) {
      // parts[1] should contain the JSON
      content = parts[1]
    }

    // Try to parse as JSON
    const jsonMatch = content?.match(/^\s*(\{.*\})\s*$/s)
    if (jsonMatch && jsonMatch[1]) {
      try {
        const parsed = JSON.parse(jsonMatch[1]) as Record<string, unknown>
        if (typeof parsed.name === 'string') {
          const toolCallId = (expectedToolCallIds?.[0] ?? `call_${Date.now()}`) as string
          toolCalls.push({
            id: toolCallId,
            name: parsed.name,
            args: (parsed.arguments as Record<string, unknown>) ?? {},
          })
          // Remove the matched tool-call markup and trim
          remainingText = (remainingText.slice(0, remainingText.indexOf(match)) +
                          remainingText.slice(remainingText.indexOf(match) + match.length)).trim()
        }
      } catch {
        // Not valid JSON, keep as remaining text
      }
    }
  }

  if (toolCalls.length === 0 || remainingText !== '') {
    return { isValid: false }
  }
  return {
    isValid: remainingText === '',
    suggestedFix: {
      toolCalls,
      remainingText,
    },
  }
}
