import type { ParsedFile, Totals, AssistantEvent } from './types'
import { emptyTotals, addTotals } from './types'
import { estimateCost } from './pricing'

export interface SessionSummary extends Totals {
  sessionId: string
  project: string
  cwd: string | null
  firstTimestamp: string
  lastTimestamp: string
  filePath: string
  models: string[]
  peakContextTokens: number
}

export interface Aggregate {
  totals: Totals
  byDay: Record<string, Totals>
  byProject: Record<string, Totals>
  byModel: Record<string, Totals>
  bySession: Record<string, SessionSummary>
  skippedLines: number
}

function eventTotals(event: AssistantEvent): Totals {
  return {
    inputTokens: event.tokens.inputTokens,
    outputTokens: event.tokens.outputTokens,
    cacheCreationInputTokens: event.tokens.cacheCreationInputTokens,
    cacheReadInputTokens: event.tokens.cacheReadInputTokens,
    cost: estimateCost(event.model, event.tokens),
    events: 1,
  }
}

function addInto(map: Record<string, Totals>, key: string, delta: Totals) {
  map[key] = addTotals(map[key] ?? emptyTotals(), delta)
}

export function buildAggregate(files: ParsedFile[]): Aggregate {
  const totals: Totals = emptyTotals()
  const byDay: Record<string, Totals> = {}
  const byProject: Record<string, Totals> = {}
  const byModel: Record<string, Totals> = {}
  const bySession: Record<string, SessionSummary> = {}
  let skippedLines = 0

  for (const file of files) {
    skippedLines += file.skippedLines
    const modelsInSession = new Set<string>()
    let sessionTotals = emptyTotals()
    let peakContextTokens = 0

    for (const event of file.events) {
      const delta = eventTotals(event)
      Object.assign(totals, addTotals(totals, delta))
      const day = event.timestamp.slice(0, 10)
      if (day) addInto(byDay, day, delta)
      addInto(byProject, file.project, delta)
      addInto(byModel, event.model, delta)
      modelsInSession.add(event.model)
      sessionTotals = addTotals(sessionTotals, delta)
      const contextTokens = event.tokens.inputTokens + event.tokens.cacheReadInputTokens + event.tokens.cacheCreationInputTokens
      if (contextTokens > peakContextTokens) peakContextTokens = contextTokens
    }

    bySession[file.sessionId] = {
      ...sessionTotals,
      sessionId: file.sessionId,
      project: file.project,
      cwd: file.meta.cwd,
      firstTimestamp: file.meta.firstTimestamp,
      lastTimestamp: file.meta.lastTimestamp,
      filePath: file.meta.filePath,
      models: Array.from(modelsInSession),
      peakContextTokens,
    }
  }

  return { totals, byDay, byProject, byModel, bySession, skippedLines }
}
