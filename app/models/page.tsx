'use client'

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface ModelBreakdown {
  model: string
  inputTokens: number
  outputTokens: number
  cost: number
  events: number
}

export default function ModelsPage() {
  const { data } = useLiveSWR<ModelBreakdown[]>('/api/models')
  const rows = [...(data ?? [])].sort((a, b) => b.cost - a.cost)

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Estimated cost by model</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="model" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip />
              <Bar dataKey="cost" fill="#8884d8" name="Estimated cost ($)" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Models</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Model</TableHead>
                <TableHead>Input tokens</TableHead>
                <TableHead>Output tokens</TableHead>
                <TableHead>Messages</TableHead>
                <TableHead>Estimated cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => (
                <TableRow key={m.model}>
                  <TableCell>{m.model}</TableCell>
                  <TableCell>{m.inputTokens.toLocaleString()}</TableCell>
                  <TableCell>{m.outputTokens.toLocaleString()}</TableCell>
                  <TableCell>{m.events.toLocaleString()}</TableCell>
                  <TableCell>${m.cost.toFixed(2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
