import { NextRequest, NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSessions, type SessionFilter } from '@/lib/data/queries'

export async function GET(request: NextRequest) {
  const repo = getRepository()
  await repo.ensureInitialized()
  const params = request.nextUrl.searchParams
  const filter: SessionFilter = {
    project: params.get('project') ?? undefined,
    model: params.get('model') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    search: params.get('search') ?? undefined,
    sortBy: (params.get('sortBy') as SessionFilter['sortBy']) ?? undefined,
    sortDir: (params.get('sortDir') as SessionFilter['sortDir']) ?? undefined,
    page: params.get('page') ? Number(params.get('page')) : undefined,
    pageSize: params.get('pageSize') ? Number(params.get('pageSize')) : undefined,
  }
  return NextResponse.json(getSessions(repo.getAggregate(), filter))
}
