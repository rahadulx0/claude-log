import { SummaryCards } from '@/components/summary-cards'
import { UsageTrendChart } from '@/components/usage-trend-chart'
import { ModelShareChart } from '@/components/model-share-chart'
import { TopProjectsTable } from '@/components/top-projects-table'
import { UnreadableBanner } from '@/components/unreadable-banner'
import { EmptyState } from '@/components/empty-state'
import { getRepository } from '@/lib/data/repository'
import { getSummary } from '@/lib/data/queries'

export default async function OverviewPage() {
  const repo = getRepository()
  await repo.ensureInitialized()
  const summary = getSummary(repo.getAggregate())

  if (summary.sessionCount === 0) {
    return (
      <EmptyState
        title="No Claude usage data found"
        description="No session files were found under ~/.claude/projects on this device yet. Use Claude Code and this dashboard will populate automatically."
      />
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <UnreadableBanner count={repo.getSkippedFileCount()} />
      <SummaryCards />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <UsageTrendChart />
        <ModelShareChart />
      </div>
      <TopProjectsTable />
    </div>
  )
}
