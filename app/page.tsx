import { SummaryCards } from '@/components/summary-cards'
import { UsageTrendChart } from '@/components/usage-trend-chart'
import { ModelShareChart } from '@/components/model-share-chart'
import { TopProjectsTable } from '@/components/top-projects-table'

export default function OverviewPage() {
  return (
    <div className="flex flex-col gap-6">
      <SummaryCards />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <UsageTrendChart />
        <ModelShareChart />
      </div>
      <TopProjectsTable />
    </div>
  )
}
