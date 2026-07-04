import { describe, it, expect } from 'vitest'
import { estimateCost } from './pricing'

describe('estimateCost', () => {
  it('computes cost from published per-token rates for a known model', () => {
    const cost = estimateCost('claude-sonnet-5', {
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 0,
    })
    // $3 input + $15 output per published Sonnet rates
    expect(cost).toBeCloseTo(18, 5)
  })

  it('returns 0 for an unrecognized model instead of a fabricated rate', () => {
    const unknown = estimateCost('some-future-model-xyz', { inputTokens: 1000, outputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 })
    expect(unknown).toBe(0)
  })

  it('returns 0 for all-zero usage', () => {
    expect(estimateCost('claude-opus-4-8', { inputTokens: 0, outputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 })).toBe(0)
  })
})
