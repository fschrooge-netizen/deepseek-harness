/**
 * Type definitions for output-limit handling and recovery.
 * @module @deepseek-ai/dsh-reasoning-recovery/types
 */

import type { StreamChunk } from '@deepseek-ai/dsh-llm'

/**
 * Represents a tool call fragment that may be malformed.
 * DeepSeek models can emit tool-call syntax as text when hitting token limits.
 */
export interface MalformedToolCall {
  /** The raw text that appears to be tool-call syntax */
  readonly rawText: string
  /** Whether this appears to be an incomplete tool call */
  readonly isIncomplete: boolean
}

/**
 * Result of attempting to parse a text fragment as a tool call.
 */
export interface ToolCallParseResult {
  /** Whether the text could be parsed as valid tool-call markup */
  readonly valid: boolean
  /** Extracted tool call data if parsing succeeded */
  readonly toolCall?: {
    id: string
    name: string
    args: Record<string, unknown>
  }
  /** Malformed tool call data if parsing partially succeeded */
  readonly malformed?: MalformedToolCall
  /** Remaining text that couldn't be parsed */
  readonly remainder?: string
}

/**
 * Checkpoint data for turn continuation after max-tokens termination.
 */
export interface TurnCheckpoint {
  /** The session id at checkpoint time */
  readonly sessionId: string
  /** The turn number that was interrupted */
  readonly turn: number
  /** The step number where interruption occurred */
  readonly step: number
  /** The last successfully processed message content */
  readonly lastContent: StreamChunk[]
  /** Any partially accumulated tool-call metadata */
  readonly pendingToolCall?: {
    partialId: string
    partialName: string
    partialArgs: string
  }
  /** Token usage at checkpoint */
  readonly usage?: {
    inputTokens: number
    outputTokens: number
  } | undefined
}

/**
 * Action to take when a turn ends with max-tokens.
 */
export type MaxTokensAction =
  | { kind: 'retry' }
  | { kind: 'checkpoint'; checkpoint: TurnCheckpoint }
  | { kind: 'abort' }
  | { kind: 'continue'; continuationText: string }

/**
 * Event data for max-tokens termination detection.
 * This event is emitted when a turn hits the output token limit.
 */
export interface MaxTokensEventData {
  /** The session id */
  readonly sessionId: string
  /** The turn number */
  readonly turn: number
  /** The step number */
  readonly step: number
  /** The accumulated text that was cut off */
  readonly cutoffText: string
  /** Raw stream chunks before termination */
  readonly chunks: StreamChunk[]
  /** Whether tool-call syntax was detected in the cutoff text */
  readonly hasToolCallSyntax: boolean
}

/**
 * Event data for malformed tool-call detection.
 * Emitted when tool-call markup is found as text rather than structured blocks.
 */
export interface MalformedToolCallEventData {
  /** The session id */
  readonly sessionId: string
  /** The original text containing tool-call syntax */
  readonly originalText: string
  /** The parsed tool call data */
  readonly parsedCall: {
    id: string
    name: string
    args: Record<string, unknown>
  }
  /** The remaining text after extraction */
  readonly remainingText?: string | undefined
}

/**
 * Config for the reasoning-recovery plugin.
 */
export interface PluginConfig {
  /** Enable automatic retry on max-tokens termination */
  readonly autoRetry?: boolean
  /** Maximum number of retry attempts */
  readonly maxRetries?: number
  /** Whether to attempt tool-call extraction from truncated output */
  readonly extractToolCalls?: boolean
}

/**
 * Config type alias for backward compatibility.
 * This is exported for use by consumers of the plugin.
 */
export type Config = PluginConfig
