'use client'

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface Summary {
  totals: { inputTokens: number; outputTokens: number; cost: number; events: number }
  projectCount: number
  sessionCount: number
  modelCount: number
  cacheHitRate: number
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function SummaryCards() {
  const { data, isLoading } = useLiveSWR<Summary>('/api/stats/summary')

  const cards = [
    { label: 'Input tokens', value: data ? formatTokens(data.totals.inputTokens) : '—' },
    { label: 'Output tokens', value: data ? formatTokens(data.totals.outputTokens) : '—' },
    { label: 'Estimated cost', value: data ? `$${data.totals.cost.toFixed(2)}` : '—' },
    { label: 'Sessions', value: data ? String(data.sessionCount) : '—' },
    { label: 'Projects', value: data ? String(data.projectCount) : '—' },
    { label: 'Cache hit rate', value: data ? `${(data.cacheHitRate * 100).toFixed(0)}%` : '—' },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-normal text-muted-foreground">{card.label}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{isLoading ? '…' : card.value}</CardContent>
        </Card>
      ))}
    </div>
  )
}
