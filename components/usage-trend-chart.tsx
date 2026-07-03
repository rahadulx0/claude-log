'use client'

import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface TimeseriesPoint {
  period: string
  inputTokens: number
  outputTokens: number
}

export function UsageTrendChart() {
  const { data } = useLiveSWR<TimeseriesPoint[]>('/api/stats/timeseries?granularity=day')

  return (
    <Card>
      <CardHeader>
        <CardTitle>Daily token usage</CardTitle>
      </CardHeader>
      <CardContent className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data ?? []}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
            <XAxis dataKey="period" fontSize={12} />
            <YAxis fontSize={12} />
            <Tooltip />
            <Area type="monotone" dataKey="inputTokens" stackId="1" stroke="#8884d8" fill="#8884d8" fillOpacity={0.4} name="Input tokens" />
            <Area type="monotone" dataKey="outputTokens" stackId="1" stroke="#82ca9d" fill="#82ca9d" fillOpacity={0.4} name="Output tokens" />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
