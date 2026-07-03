'use client'

import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface ProjectBreakdown {
  project: string
  inputTokens: number
  outputTokens: number
  cost: number
  events: number
}

export function TopProjectsTable() {
  const { data } = useLiveSWR<ProjectBreakdown[]>('/api/projects')
  const top = [...(data ?? [])].sort((a, b) => b.cost - a.cost).slice(0, 10)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Top projects</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Input tokens</TableHead>
              <TableHead>Output tokens</TableHead>
              <TableHead>Estimated cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {top.map((p) => (
              <TableRow key={p.project}>
                <TableCell>
                  <Link href={`/projects/${encodeURIComponent(p.project)}`} className="hover:underline">
                    {p.project}
                  </Link>
                </TableCell>
                <TableCell>{p.inputTokens.toLocaleString()}</TableCell>
                <TableCell>{p.outputTokens.toLocaleString()}</TableCell>
                <TableCell>${p.cost.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
