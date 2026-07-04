import type { Aggregate, SessionSummary } from './aggregator'
import type { ParsedFile, Totals } from './types'
import { emptyTotals } from './types'
import { getContextWindowLimit } from './contextWindow'

export function getSummary(agg: Aggregate) {
  const cacheReadTokens = agg.totals.cacheReadInputTokens
  const cacheWriteTokens = agg.totals.cacheCreationInputTokens
  const cacheHitRate = cacheReadTokens + cacheWriteTokens > 0 ? cacheReadTokens / (cacheReadTokens + cacheWriteTokens) : 0

  return {
    totals: agg.totals,
    projectCount: Object.keys(agg.byProject).length,
    sessionCount: Object.keys(agg.bySession).length,
    modelCount: Object.keys(agg.byModel).length,
    cacheHitRate,
  }
}

function periodKey(day: string, granularity: 'day' | 'week' | 'month'): string {
  if (granularity === 'day') return day
  const date = new Date(`${day}T00:00:00.000Z`)
  if (granularity === 'month') return day.slice(0, 7)
  const dayOfWeek = date.getUTCDay()
  const monday = new Date(date)
  monday.setUTCDate(date.getUTCDate() - ((dayOfWeek + 6) % 7))
  return monday.toISOString().slice(0, 10)
}

export function getTimeseries(agg: Aggregate, granularity: 'day' | 'week' | 'month' = 'day'): Array<{ period: string } & Totals> {
  const buckets: Record<string, Totals> = {}
  for (const [day, totals] of Object.entries(agg.byDay)) {
    const key = periodKey(day, granularity)
    const current = buckets[key] ?? emptyTotals()
    buckets[key] = {
      inputTokens: current.inputTokens + totals.inputTokens,
      outputTokens: current.outputTokens + totals.outputTokens,
      cacheCreationInputTokens: current.cacheCreationInputTokens + totals.cacheCreationInputTokens,
      cacheReadInputTokens: current.cacheReadInputTokens + totals.cacheReadInputTokens,
      cost: current.cost + totals.cost,
      events: current.events + totals.events,
    }
  }
  return Object.entries(buckets)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([period, totals]) => ({ period, ...totals }))
}

export function getProjectBreakdown(agg: Aggregate): Array<{ project: string } & Totals> {
  return Object.entries(agg.byProject).map(([project, totals]) => ({ project, ...totals }))
}

export function getModelBreakdown(agg: Aggregate): Array<{ model: string } & Totals> {
  return Object.entries(agg.byModel).map(([model, totals]) => ({ model, ...totals }))
}

export interface SessionFilter {
  project?: string
  model?: string
  from?: string
  to?: string
  search?: string
  sortBy?: 'lastTimestamp' | 'cost' | 'events'
  sortDir?: 'asc' | 'desc'
  page?: number
  pageSize?: number
}

export function getSessions(
  agg: Aggregate,
  filter: SessionFilter = {},
): { items: Array<SessionSummary & { contextWindowLimit: number; contextUtilization: number }>; total: number } {
  let items = Object.values(agg.bySession).map((s) => {
    const limit = getContextWindowLimit(s.models[0] ?? '')
    return { ...s, contextWindowLimit: limit, contextUtilization: limit > 0 ? s.peakContextTokens / limit : 0 }
  })

  if (filter.project) items = items.filter((s) => s.project === filter.project)
  if (filter.model) items = items.filter((s) => s.models.includes(filter.model!))
  if (filter.from) items = items.filter((s) => s.lastTimestamp >= filter.from!)
  if (filter.to) items = items.filter((s) => s.firstTimestamp <= filter.to!)
  if (filter.search) {
    const needle = filter.search.toLowerCase()
    items = items.filter((s) => s.sessionId.toLowerCase().includes(needle) || s.project.toLowerCase().includes(needle) || (s.cwd ?? '').toLowerCase().includes(needle))
  }

  const sortBy = filter.sortBy ?? 'lastTimestamp'
  const dir = filter.sortDir === 'asc' ? 1 : -1
  items = [...items].sort((a, b) => {
    if (a[sortBy] < b[sortBy]) return -1 * dir
    if (a[sortBy] > b[sortBy]) return 1 * dir
    return 0
  })

  const total = items.length
  const page = filter.page ?? 1
  const pageSize = filter.pageSize ?? 25
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), total }
}

export function getSessionDetail(files: ParsedFile[], sessionId: string): ParsedFile | null {
  return files.find((f) => f.sessionId === sessionId) ?? null
}
