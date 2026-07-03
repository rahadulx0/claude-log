import { getRepository } from '@/lib/data/repository'

export const dynamic = 'force-dynamic'

export async function GET() {
  const repo = getRepository()
  await repo.ensureInitialized()

  const encoder = new TextEncoder()
  let unsubscribe: () => void
  let heartbeat: ReturnType<typeof setInterval>

  const stream = new ReadableStream({
    start(controller) {
      unsubscribe = repo.onUpdate(() => {
        controller.enqueue(encoder.encode('data: update\n\n'))
      })
      heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(': heartbeat\n\n'))
      }, 30_000)
    },
    cancel() {
      unsubscribe?.()
      clearInterval(heartbeat)
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
