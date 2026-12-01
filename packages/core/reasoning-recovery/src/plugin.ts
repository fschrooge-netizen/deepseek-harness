/**
 * Cordis plugin for max-tokens termination handling and recovery.
 * @module @deepseek-ai/dsh-reasoning-recovery/plugin
 */

import type { Context } from '@deepseek-ai/cordis'

/** Config for the reasoning-recovery plugin */
export type PluginConfig = Readonly<{
  /** Enable automatic retry on max-tokens termination */
  readonly autoRetry?: boolean
  /** Maximum number of retry attempts */
  readonly maxRetries?: number
  /** Whether to attempt tool-call extraction from truncated output */
  readonly extractToolCalls?: boolean
}>

/** Default plugin config */
export const DefaultConfig: PluginConfig = {
  autoRetry: true,
  maxRetries: 3,
  extractToolCalls: true,
}

export const name = 'reasoning-recovery'

/** Inject dependencies: none for now, but may need 'agents' or similar in future */
export const inject = []

/**
 * Main plugin apply function.
 * Registers hooks for max-tokens detection and malformed tool-call handling.
 *
 * @param ctx - plugin context
 * @param _config - plugin configuration (unused in current implementation)
 */
export async function apply(
  _ctx: Context,
  _config: PluginConfig = DefaultConfig,
): Promise<void> {
  // This plugin currently provides utility functions.
  // Integration with agent-loop hooks can be added in future updates.
  // The recovery functions are exported from 'recovery.ts' for direct use.
}
