import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import type { AssistantEvent, ParsedFile } from './types'

export async function parseSessionFile(filePath: string, project: string): Promise<ParsedFile> {
  const events: AssistantEvent[] = []
  let sessionId = ''
  let cwd: string | null = null
  let gitBranch: string | null = null
  let firstTimestamp: string | null = null
  let lastTimestamp: string | null = null
  let skippedLines = 0

  const rl = createInterface({ input: createReadStream(filePath, 'utf8'), crlfDelay: Infinity })

  for await (const line of rl) {
    const trimmed = line.trim()
    if (!trimmed) continue

    let obj: any
    try {
      obj = JSON.parse(trimmed)
    } catch {
      skippedLines++
      continue
    }

    if (typeof obj.sessionId === 'string') sessionId = obj.sessionId
    if (typeof obj.cwd === 'string') cwd = obj.cwd
    if (typeof obj.gitBranch === 'string') gitBranch = obj.gitBranch
    if (typeof obj.timestamp === 'string') {
      if (!firstTimestamp || obj.timestamp < firstTimestamp) firstTimestamp = obj.timestamp
      if (!lastTimestamp || obj.timestamp > lastTimestamp) lastTimestamp = obj.timestamp
    }

    if (obj.type === 'assistant' && obj.message?.usage) {
      const u = obj.message.usage
      events.push({
        type: 'assistant',
        sessionId: obj.sessionId ?? sessionId,
        project,
        cwd: obj.cwd ?? cwd,
        model: obj.message.model ?? 'unknown',
        timestamp: obj.timestamp,
        tokens: {
          inputTokens: u.input_tokens ?? 0,
          outputTokens: u.output_tokens ?? 0,
          cacheCreationInputTokens: u.cache_creation_input_tokens ?? 0,
          cacheReadInputTokens: u.cache_read_input_tokens ?? 0,
        },
        serviceTier: u.service_tier ?? null,
      })
    }
  }

  return {
    sessionId,
    project,
    events,
    meta: {
      sessionId,
      project,
      cwd,
      gitBranch,
      firstTimestamp: firstTimestamp ?? '',
      lastTimestamp: lastTimestamp ?? '',
      filePath,
    },
    skippedLines,
  }
}
