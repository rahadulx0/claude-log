import { describe, it, expect } from 'vitest'
import { buildAggregate } from './aggregator'
import { getSummary, getTimeseries, getProjectBreakdown, getModelBreakdown, getSessions, getSessionDetail } from './queries'
import type { ParsedFile } from './types'

function file(sessionId: string, project: string, model: string, day: string, inputTokens: number): ParsedFile {
  const timestamp = `${day}T10:00:00.000Z`
  return {
    sessionId,
    project,
    events: [{ type: 'assistant', sessionId, project, cwd: null, model, timestamp, tokens: { inputTokens, outputTokens: 1, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 }, serviceTier: 'standard' }],
    meta: { sessionId, project, cwd: `/x/${project}`, gitBranch: 'main', firstTimestamp: timestamp, lastTimestamp: timestamp, filePath: `/fake/${sessionId}.jsonl` },
    skippedLines: 0,
  }
}

const files: ParsedFile[] = [
  file('sess-1', 'proj-a', 'claude-opus-4-8', '2026-07-01', 100),
  file('sess-2', 'proj-b', 'claude-sonnet-5', '2026-07-02', 200),
]
const agg = buildAggregate(files)

describe('queries', () => {
  it('getSummary counts projects, sessions, models', () => {
    const summary = getSummary(agg)
    expect(summary.projectCount).toBe(2)
    expect(summary.sessionCount).toBe(2)
    expect(summary.modelCount).toBe(2)
    expect(summary.totals.inputTokens).toBe(300)
  })

  it('getTimeseries returns one entry per day sorted ascending', () => {
    const series = getTimeseries(agg, 'day')
    expect(series.map((s) => s.period)).toEqual(['2026-07-01', '2026-07-02'])
  })

  it('getProjectBreakdown and getModelBreakdown list every key', () => {
    expect(getProjectBreakdown(agg).map((p) => p.project).sort()).toEqual(['proj-a', 'proj-b'])
    expect(getModelBreakdown(agg).map((m) => m.model).sort()).toEqual(['claude-opus-4-8', 'claude-sonnet-5'])
  })

  it('getSessions filters by project and paginates', () => {
    const result = getSessions(agg, { project: 'proj-a', page: 1, pageSize: 10 })
    expect(result.total).toBe(1)
    expect(result.items[0].sessionId).toBe('sess-1')
    expect(result.items[0].contextUtilization).toBeCloseTo(100 / 200_000, 10)
    expect(result.items[0].contextWindowLimit).toBe(200_000)
  })

  it('getSessionDetail finds a parsed file by sessionId or returns null', () => {
    expect(getSessionDetail(files, 'sess-2')?.project).toBe('proj-b')
    expect(getSessionDetail(files, 'nope')).toBeNull()
  })
})
