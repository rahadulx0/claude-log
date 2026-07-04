import { describe, it, expect } from 'vitest'
import { buildAggregate } from './aggregator'
import type { ParsedFile } from './types'

function makeFile(overrides: Partial<ParsedFile>): ParsedFile {
  return {
    sessionId: 'sess-1',
    project: 'demo-project',
    events: [],
    meta: {
      sessionId: 'sess-1',
      project: 'demo-project',
      cwd: '/Users/x/demo-project',
      gitBranch: 'main',
      firstTimestamp: '2026-07-01T10:00:00.000Z',
      lastTimestamp: '2026-07-01T10:05:00.000Z',
      filePath: '/fake/sess-1.jsonl',
    },
    skippedLines: 0,
    ...overrides,
  }
}

describe('buildAggregate', () => {
  it('sums totals, by-day, by-project, by-model, and by-session across files', () => {
    const files: ParsedFile[] = [
      makeFile({
        sessionId: 'sess-1',
        events: [
          { type: 'assistant', sessionId: 'sess-1', project: 'demo-project', cwd: null, model: 'claude-opus-4-8', timestamp: '2026-07-01T10:00:00.000Z', tokens: { inputTokens: 100, outputTokens: 50, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 }, serviceTier: 'standard' },
        ],
      }),
      makeFile({
        sessionId: 'sess-2',
        meta: { sessionId: 'sess-2', project: 'demo-project', cwd: '/Users/x/demo-project', gitBranch: 'main', firstTimestamp: '2026-07-02T09:00:00.000Z', lastTimestamp: '2026-07-02T09:00:00.000Z', filePath: '/fake/sess-2.jsonl' },
        events: [
          { type: 'assistant', sessionId: 'sess-2', project: 'demo-project', cwd: null, model: 'claude-sonnet-5', timestamp: '2026-07-02T09:00:00.000Z', tokens: { inputTokens: 200, outputTokens: 20, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 }, serviceTier: 'standard' },
        ],
      }),
    ]

    const agg = buildAggregate(files)

    expect(agg.totals.inputTokens).toBe(300)
    expect(agg.totals.outputTokens).toBe(70)
    expect(agg.totals.events).toBe(2)
    expect(agg.byDay['2026-07-01'].inputTokens).toBe(100)
    expect(agg.byDay['2026-07-02'].inputTokens).toBe(200)
    expect(agg.byProject['demo-project'].events).toBe(2)
    expect(agg.byModel['claude-opus-4-8'].outputTokens).toBe(50)
    expect(agg.byModel['claude-sonnet-5'].outputTokens).toBe(20)
    expect(agg.bySession['sess-1'].events).toBe(1)
    expect(agg.bySession['sess-2'].models).toEqual(['claude-sonnet-5'])
    expect(agg.bySession['sess-1'].peakContextTokens).toBe(100)
    expect(agg.bySession['sess-2'].peakContextTokens).toBe(200)
    expect(agg.totals.cost).toBeGreaterThan(0)
  })

  it('sums skippedLines across files and returns zeroed totals for an empty input', () => {
    const agg = buildAggregate([])
    expect(agg.totals.events).toBe(0)
    expect(agg.totals.cost).toBe(0)
    expect(agg.skippedLines).toBe(0)
    expect(Object.keys(agg.byDay)).toHaveLength(0)
  })
})
