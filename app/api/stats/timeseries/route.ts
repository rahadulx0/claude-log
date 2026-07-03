import { NextRequest, NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getTimeseries } from '@/lib/data/queries'

export async function GET(request: NextRequest) {
  const repo = getRepository()
  await repo.ensureInitialized()
  const granularity = (request.nextUrl.searchParams.get('granularity') ?? 'day') as 'day' | 'week' | 'month'
  return NextResponse.json(getTimeseries(repo.getAggregate(), granularity))
}
