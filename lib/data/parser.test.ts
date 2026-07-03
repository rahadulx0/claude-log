import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { parseSessionFile } from './parser'

const FIXTURES = path.join(__dirname, '__fixtures__')

describe('parseSessionFile', () => {
  it('extracts assistant events with usage and session metadata', async () => {
    const result = await parseSessionFile(path.join(FIXTURES, 'session-basic.jsonl'), 'demo-project')

    expect(result.sessionId).toBe('sess-1')
    expect(result.project).toBe('demo-project')
    expect(result.events).toHaveLength(2)
    expect(result.events[0]).toMatchObject({
      type: 'assistant',
      sessionId: 'sess-1',
      model: 'claude-opus-4-8',
      cwd: '/Users/rahadul/Documents/demo-project',
      tokens: { inputTokens: 100, outputTokens: 50, cacheCreationInputTokens: 10, cacheReadInputTokens: 5 },
    })
    expect(result.meta.gitBranch).toBe('main')
    expect(result.meta.firstTimestamp).toBe('2026-07-01T09:59:00.000Z')
    expect(result.meta.lastTimestamp).toBe('2026-07-01T10:05:00.000Z')
    expect(result.skippedLines).toBe(0)
  })

  it('skips malformed lines without throwing', async () => {
    const result = await parseSessionFile(path.join(FIXTURES, 'session-with-bad-line.jsonl'), 'demo-project')

    expect(result.skippedLines).toBe(1)
    expect(result.events).toHaveLength(1)
    expect(result.events[0].model).toBe('claude-sonnet-5')
  })
})
