'use client'

import Link from 'next/link'
import { use } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface SessionSummary {
  sessionId: string
  cost: number
  inputTokens: number
  outputTokens: number
  events: number
  lastTimestamp: string
  models: string[]
}

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data } = useLiveSWR<{ items: SessionSummary[]; total: number }>(`/api/projects/${encodeURIComponent(id)}`)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{decodeURIComponent(id)}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Session</TableHead>
              <TableHead>Models</TableHead>
              <TableHead>Input tokens</TableHead>
              <TableHead>Output tokens</TableHead>
              <TableHead>Last active</TableHead>
              <TableHead>Estimated cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.items ?? []).map((s) => (
              <TableRow key={s.sessionId}>
                <TableCell>
                  <Link href={`/sessions/${s.sessionId}`} className="hover:underline">
                    {s.sessionId.slice(0, 8)}
                  </Link>
                </TableCell>
                <TableCell>{s.models.join(', ')}</TableCell>
                <TableCell>{s.inputTokens.toLocaleString()}</TableCell>
                <TableCell>{s.outputTokens.toLocaleString()}</TableCell>
                <TableCell>{new Date(s.lastTimestamp).toLocaleString()}</TableCell>
                <TableCell>${s.cost.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
