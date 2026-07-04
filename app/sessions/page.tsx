'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface SessionSummary {
  sessionId: string
  project: string
  cost: number
  inputTokens: number
  outputTokens: number
  events: number
  lastTimestamp: string
  models: string[]
  contextUtilization: number
}

type SortBy = 'lastTimestamp' | 'cost' | 'events'

function formatTimestamp(ts: string): string {
  return ts ? new Date(ts).toLocaleString() : '—'
}

export default function SessionsPage() {
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortBy>('lastTimestamp')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const pageSize = 25

  const query = useMemo(() => {
    const params = new URLSearchParams({ sortBy, sortDir, page: String(page), pageSize: String(pageSize) })
    if (search) params.set('search', search)
    return params.toString()
  }, [search, sortBy, sortDir, page])

  const { data } = useLiveSWR<{ items: SessionSummary[]; total: number }>(`/api/sessions?${query}`)
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1

  function toggleSort(column: SortBy) {
    if (sortBy === column) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(column)
      setSortDir('desc')
    }
    setPage(1)
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Sessions</CardTitle>
        <Input
          placeholder="Search by session, project, or path…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          className="max-w-xs"
        />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Session</TableHead>
              <TableHead>Project</TableHead>
              <TableHead>Models</TableHead>
              <TableHead className="cursor-pointer" onClick={() => toggleSort('events')}>
                Messages {sortBy === 'events' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </TableHead>
              <TableHead className="cursor-pointer" onClick={() => toggleSort('lastTimestamp')}>
                Last active {sortBy === 'lastTimestamp' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </TableHead>
              <TableHead className="cursor-pointer" onClick={() => toggleSort('cost')}>
                Estimated cost {sortBy === 'cost' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </TableHead>
              <TableHead>Context used</TableHead>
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
                <TableCell>
                  <Link href={`/projects/${encodeURIComponent(s.project)}`} className="hover:underline">
                    {s.project}
                  </Link>
                </TableCell>
                <TableCell>{s.models.join(', ')}</TableCell>
                <TableCell>{s.events.toLocaleString()}</TableCell>
                <TableCell>{formatTimestamp(s.lastTimestamp)}</TableCell>
                <TableCell>${s.cost.toFixed(2)}</TableCell>
                <TableCell
                  title="Estimated share of the model's context window used in this session's largest turn — can exceed 100% for very long sessions since this is an approximation."
                >
                  {s.contextUtilization > 1 ? '100%+' : `${(s.contextUtilization * 100).toFixed(0)}%`}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages} ({data?.total ?? 0} sessions)
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
