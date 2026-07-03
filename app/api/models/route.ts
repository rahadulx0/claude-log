import { NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getModelBreakdown } from '@/lib/data/queries'

export async function GET() {
  const repo = getRepository()
  await repo.ensureInitialized()
  return NextResponse.json(getModelBreakdown(repo.getAggregate()))
}
