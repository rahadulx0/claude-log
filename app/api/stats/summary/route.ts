import { NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSummary } from '@/lib/data/queries'

export async function GET() {
  const repo = getRepository()
  await repo.ensureInitialized()
  return NextResponse.json({ ...getSummary(repo.getAggregate()), skippedFileCount: repo.getSkippedFileCount() })
}
