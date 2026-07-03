import { NextRequest, NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSessions } from '@/lib/data/queries'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const repo = getRepository()
  await repo.ensureInitialized()
  const sessions = getSessions(repo.getAggregate(), { project: id, pageSize: 1000 })
  return NextResponse.json(sessions)
}
