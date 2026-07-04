import { describe, it, expect } from 'vitest'
import { getContextWindowLimit } from './contextWindow'

describe('getContextWindowLimit', () => {
  it('returns the known limit for a recognized model', () => {
    expect(getContextWindowLimit('claude-sonnet-5')).toBe(200_000)
  })

  it('falls back to a default limit for an unrecognized model', () => {
    expect(getContextWindowLimit('some-future-model-xyz')).toBe(200_000)
  })
})
