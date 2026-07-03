import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

describe('GET /api/stats/summary', () => {
  let tmpHome: string
  const originalHome = process.env.CLAUDE_DASHBOARD_HOME

  beforeAll(() => {
    tmpHome = mkdtempSync(path.join(os.tmpdir(), 'claude-home-api-'))
    const projectDir = path.join(tmpHome, 'projects', '-Users-x-demo')
    mkdirSync(projectDir, { recursive: true })
    writeFileSync(
      path.join(projectDir, 'sess-1.jsonl'),
      JSON.stringify({
        type: 'assistant', sessionId: 'sess-1', cwd: '/Users/x/demo', gitBranch: 'main',
        timestamp: '2026-07-01T10:00:00.000Z',
        message: { model: 'claude-sonnet-5', usage: { input_tokens: 100, output_tokens: 20, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, service_tier: 'standard' } },
      }) + '\n',
    )
    process.env.CLAUDE_DASHBOARD_HOME = tmpHome
  })

  afterAll(() => {
    rmSync(tmpHome, { recursive: true, force: true })
    if (originalHome === undefined) delete process.env.CLAUDE_DASHBOARD_HOME
    else process.env.CLAUDE_DASHBOARD_HOME = originalHome
  })

  it('returns aggregate totals for the resolved claude home', async () => {
    const { GET } = await import('./route')
    const response = await GET()
    const body = await response.json()
    expect(body.totals.inputTokens).toBe(100)
    expect(body.sessionCount).toBe(1)
  })
})
