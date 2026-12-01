/**
 * Tests for the reasoning-recovery module.
 */

import { describe, expect, it } from 'vitest'
import { parseToolCallFromText, validateToolCallMarkup, extractTextFromChunks } from '../src/recovery.ts'
import type { StreamChunk } from '@deepseek-ai/dsh-llm'

describe('parseToolCallFromText', () => {
  it('returns invalid for plain text without tool-call syntax', () => {
    const result = parseToolCallFromText('Hello, world!')
    expect(result.valid).toBe(false)
  })

  it('parses valid tool-call markup', () => {
    const result = parseToolCallFromText('```\n{"name": "weather", "arguments": {"location": "Cape Town"}}\n```')
    expect(result.valid).toBe(true)
    if (result.toolCall) {
      expect(result.toolCall.name).toBe('weather')
      expect(result.toolCall.args).toEqual({ location: 'Cape Town' })
    }
  })

  it('parses tool-call with empty arguments', () => {
    const result = parseToolCallFromText('```\n{"name": "test", "arguments": {}}\n```')
    expect(result.valid).toBe(true)
    if (result.toolCall) {
      expect(result.toolCall.name).toBe('test')
      expect(result.toolCall.args).toEqual({})
    }
  })

  it('detects malformed tool-call with incomplete JSON', () => {
    // Test with valid JSON first
    const validResult = parseToolCallFromText('```tool_call\n{"name": "weather", "arguments": {"location": "Cape Town"}}\n```')
    expect(validResult.valid).toBe(true)

    // Test with incomplete JSON (missing closing brace)
    const incompleteResult = parseToolCallFromText('```tool_call\n{"name": "weather", "arguments": {"location": "Cape Town"}\n```')
    expect(incompleteResult.valid).toBe(false)
    expect(incompleteResult.malformed).toBeDefined()
    expect(incompleteResult.malformed?.isIncomplete).toBe(true)
  })

  it('detects tool-call with missing name', () => {
    const result = parseToolCallFromText('```\n{"arguments": {"location": "Cape Town"}}\n```')
    expect(result.valid).toBe(false)
  })

  it('returns remainder for valid parse', () => {
    const result = parseToolCallFromText('```\n{"name": "test", "arguments": {}}\n``` some extra text')
    expect(result.valid).toBe(true)
    expect(result.remainder).toBe('some extra text')
  })
})

describe('validateToolCallMarkup', () => {
  it('returns valid for plain text', () => {
    const result = validateToolCallMarkup('Hello, world!')
    expect(result.isValid).toBe(true)
  })

  it('validates tool-call markup in text', () => {
    const result = validateToolCallMarkup('```tool_call\n{"name": "weather", "arguments": {"location": "Cape Town"}}\n```')
    expect(result.isValid).toBe(true)
    expect(result.suggestedFix?.toolCalls).toHaveLength(1)
    const toolCall = result.suggestedFix?.toolCalls[0]
    expect(toolCall?.name).toBe('weather')
    expect(toolCall?.args).toEqual({ location: 'Cape Town' })
  })

  it('detects malformed tool-call in mixed content', () => {
    const result = validateToolCallMarkup('Hello ```\n{"name": "test", "arguments": {}}\n``` world')
    expect(result.isValid).toBe(false)
    expect(result.suggestedFix).toBeUndefined()
  })
})

describe('extractTextFromChunks', () => {
  it('extracts text from text-delta chunks', () => {
    const chunks: StreamChunk[] = [
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'Hello' },
      { type: 'text-delta', index: 0, text: ', ' },
      { type: 'text-delta', index: 0, text: 'world' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'Hello, world' } },
      { type: 'usage', usage: { inputTokens: 5, outputTokens: 5 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ]
    expect(extractTextFromChunks(chunks)).toBe('Hello, world')
  })

  it('returns empty string for empty chunks', () => {
    const chunks: StreamChunk[] = [
      { type: 'finish', reason: { kind: 'stop' } },
    ]
    expect(extractTextFromChunks(chunks)).toBe('')
  })
})
