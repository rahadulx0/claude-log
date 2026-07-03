import type { UsageTokens } from './types'

export interface ModelPricing {
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
}

function perMillion(input: number, output: number, cacheWrite: number, cacheRead: number): ModelPricing {
  return { input: input / 1_000_000, output: output / 1_000_000, cacheWrite: cacheWrite / 1_000_000, cacheRead: cacheRead / 1_000_000 }
}

export const PRICING_TABLE: Record<string, ModelPricing> = {
  'claude-opus-4-8': perMillion(15, 75, 18.75, 1.5),
  'claude-sonnet-5': perMillion(3, 15, 3.75, 0.3),
  'claude-haiku-4-5-20251001': perMillion(1, 5, 1.25, 0.1),
}

const DEFAULT_MODEL = 'claude-sonnet-5'

export function estimateCost(model: string, tokens: UsageTokens): number {
  const rates = PRICING_TABLE[model] ?? PRICING_TABLE[DEFAULT_MODEL]
  return (
    tokens.inputTokens * rates.input +
    tokens.outputTokens * rates.output +
    tokens.cacheCreationInputTokens * rates.cacheWrite +
    tokens.cacheReadInputTokens * rates.cacheRead
  )
}
