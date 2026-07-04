'use client'

import { use } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface AssistantEvent {
  timestamp: string
  model: string
  tokens: { inputTokens: number; outputTokens: number; cacheCreationInputTokens: number; cacheReadInputTokens: number }
}

interface SessionDetail {
  sessionId: string
  project: string
  events: AssistantEvent[]
  meta: { cwd: string | null; gitBranch: string | null; firstTimestamp: string; lastTimestamp: string }
}

function formatTimestamp(ts: string): string {
  return ts ? new Date(ts).toLocaleString() : '—'
}

export default function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data } = useLiveSWR<SessionDetail>(`/api/sessions/${id}`)

  if (!data) return <p className="text-muted-foreground">Loading…</p>

  const peakContext = Math.max(0, ...data.events.map((e) => e.tokens.inputTokens + e.tokens.cacheReadInputTokens + e.tokens.cacheCreationInputTokens))

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{data.sessionId}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-sm text-muted-foreground">
          <Badge variant="outline">{data.project}</Badge>
          {data.meta.gitBranch && <Badge variant="outline">branch: {data.meta.gitBranch}</Badge>}
          <Badge variant="outline">peak context: {peakContext.toLocaleString()} tokens</Badge>
          <span>{data.meta.cwd}</span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Message timeline</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col divide-y">
          {data.events.map((event, index) => (
            <div key={index} className="flex items-center justify-between py-2 text-sm">
              <span className="text-muted-foreground">{formatTimestamp(event.timestamp)}</span>
              <Badge variant="outline">{event.model}</Badge>
              <span>in: {event.tokens.inputTokens.toLocaleString()}</span>
              <span>out: {event.tokens.outputTokens.toLocaleString()}</span>
              <span>cache read: {event.tokens.cacheReadInputTokens.toLocaleString()}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
