export interface UsageTokens {
  inputTokens: number
  outputTokens: number
  cacheCreationInputTokens: number
  cacheReadInputTokens: number
}

export interface AssistantEvent {
  type: 'assistant'
  sessionId: string
  project: string
  cwd: string | null
  model: string
  timestamp: string
  tokens: UsageTokens
  serviceTier: string | null
}

export interface SessionMeta {
  sessionId: string
  project: string
  cwd: string | null
  gitBranch: string | null
  firstTimestamp: string
  lastTimestamp: string
  filePath: string
}

export interface ParsedFile {
  sessionId: string
  project: string
  events: AssistantEvent[]
  meta: SessionMeta
  skippedLines: number
}

export interface Totals {
  inputTokens: number
  outputTokens: number
  cacheCreationInputTokens: number
  cacheReadInputTokens: number
  cost: number
  events: number
}

export function emptyTotals(): Totals {
  return { inputTokens: 0, outputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, cost: 0, events: 0 }
}

export function addTotals(a: Totals, b: Totals): Totals {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheCreationInputTokens: a.cacheCreationInputTokens + b.cacheCreationInputTokens,
    cacheReadInputTokens: a.cacheReadInputTokens + b.cacheReadInputTokens,
    cost: a.cost + b.cost,
    events: a.events + b.events,
  }
}
