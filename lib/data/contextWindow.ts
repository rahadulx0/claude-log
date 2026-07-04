export const CONTEXT_WINDOW_LIMITS: Record<string, number> = {
  'claude-opus-4-8': 200_000,
  'claude-sonnet-5': 200_000,
  'claude-haiku-4-5-20251001': 200_000,
}

const DEFAULT_CONTEXT_WINDOW_LIMIT = 200_000

export function getContextWindowLimit(model: string): number {
  return CONTEXT_WINDOW_LIMITS[model] ?? DEFAULT_CONTEXT_WINDOW_LIMIT
}
