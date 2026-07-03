'use client'

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface ModelBreakdown {
  model: string
  inputTokens: number
  outputTokens: number
}

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#0088FE']

export function ModelShareChart() {
  const { data } = useLiveSWR<ModelBreakdown[]>('/api/models')
  const chartData = (data ?? []).map((m) => ({ name: m.model, value: m.inputTokens + m.outputTokens }))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Token share by model</CardTitle>
      </CardHeader>
      <CardContent className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90}>
              {chartData.map((_, index) => (
                <Cell key={index} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
