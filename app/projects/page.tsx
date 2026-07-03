'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface ProjectBreakdown {
  project: string
  inputTokens: number
  outputTokens: number
  cost: number
  events: number
}

export default function ProjectsPage() {
  const { data } = useLiveSWR<ProjectBreakdown[]>('/api/projects')
  const [search, setSearch] = useState('')

  const rows = (data ?? [])
    .filter((p) => p.project.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b.cost - a.cost)

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Projects</CardTitle>
        <Input placeholder="Search projects…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Input tokens</TableHead>
              <TableHead>Output tokens</TableHead>
              <TableHead>Events</TableHead>
              <TableHead>Estimated cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.project}>
                <TableCell>
                  <Link href={`/projects/${encodeURIComponent(p.project)}`} className="hover:underline">
                    {p.project}
                  </Link>
                </TableCell>
                <TableCell>{p.inputTokens.toLocaleString()}</TableCell>
                <TableCell>{p.outputTokens.toLocaleString()}</TableCell>
                <TableCell>{p.events.toLocaleString()}</TableCell>
                <TableCell>${p.cost.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
