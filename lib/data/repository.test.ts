import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, appendFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Repository } from './repository'

function writeSession(dir: string, project: string, sessionId: string, inputTokens: number) {
  const projectDir = path.join(dir, 'projects', project)
  mkdirSync(projectDir, { recursive: true })
  const filePath = path.join(projectDir, `${sessionId}.jsonl`)
  const line = JSON.stringify({
    type: 'assistant',
    sessionId,
    cwd: `/Users/x/${project}`,
    gitBranch: 'main',
    timestamp: '2026-07-01T10:00:00.000Z',
    message: { model: 'claude-sonnet-5', usage: { input_tokens: inputTokens, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, service_tier: 'standard' } },
  })
  writeFileSync(filePath, line + '\n')
  return filePath
}

describe('Repository', () => {
  let tmpHome: string
  let cachePath: string

  beforeEach(() => {
    tmpHome = mkdtempSync(path.join(os.tmpdir(), 'claude-home-repo-'))
    cachePath = path.join(tmpHome, 'cache.json')
  })

  afterEach(() => {
    rmSync(tmpHome, { recursive: true, force: true })
  })

  it('parses discovered files on init and exposes an aggregate', async () => {
    writeSession(tmpHome, '-Users-x-demo', 'sess-1', 100)
    const repo = new Repository(tmpHome, cachePath)
    await repo.init()

    const agg = repo.getAggregate()
    expect(agg.totals.inputTokens).toBe(100)
    expect(agg.bySession['sess-1']).toBeDefined()
  })

  it('reuses cached parse results on a second init when files are unchanged', async () => {
    writeSession(tmpHome, '-Users-x-demo', 'sess-1', 100)
    const first = new Repository(tmpHome, cachePath)
    await first.init()
    await first.persist()

    const second = new Repository(tmpHome, cachePath)
    await second.init()
    expect(second.getAggregate().totals.inputTokens).toBe(100)
    expect(second.getParsedFiles()).toHaveLength(1)
  })

  it('refreshFile re-parses a changed file and updates the aggregate', async () => {
    const filePath = writeSession(tmpHome, '-Users-x-demo', 'sess-1', 100)
    const repo = new Repository(tmpHome, cachePath)
    await repo.init()

    appendFileSync(filePath, JSON.stringify({
      type: 'assistant', sessionId: 'sess-1', cwd: '/Users/x/-Users-x-demo', gitBranch: 'main',
      timestamp: '2026-07-01T10:05:00.000Z',
      message: { model: 'claude-sonnet-5', usage: { input_tokens: 50, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, service_tier: 'standard' } },
    }) + '\n')

    await repo.refreshFile(filePath, '-Users-x-demo')
    expect(repo.getAggregate().totals.inputTokens).toBe(150)
  })

  it('notifies subscribers when refreshFile updates the aggregate', async () => {
    const filePath = writeSession(tmpHome, '-Users-x-demo', 'sess-1', 100)
    const repo = new Repository(tmpHome, cachePath)
    await repo.init()

    let notified = false
    const unsubscribe = repo.onUpdate(() => { notified = true })

    appendFileSync(filePath, JSON.stringify({
      type: 'assistant', sessionId: 'sess-1', cwd: '/Users/x/-Users-x-demo', gitBranch: 'main',
      timestamp: '2026-07-01T10:05:00.000Z',
      message: { model: 'claude-sonnet-5', usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, service_tier: 'standard' } },
    }) + '\n')
    await repo.refreshFile(filePath, '-Users-x-demo')

    expect(notified).toBe(true)
    unsubscribe()
  })
})
