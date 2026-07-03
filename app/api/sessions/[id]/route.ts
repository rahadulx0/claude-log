import { NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSessionDetail } from '@/lib/data/queries'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const repo = getRepository()
  await repo.ensureInitialized()
  const detail = getSessionDetail(repo.getParsedFiles(), id)
  if (!detail) return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  return NextResponse.json(detail)
}
