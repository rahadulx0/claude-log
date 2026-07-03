import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadCache, saveCache, type CacheEntry } from './cache'

describe('cache round-trip', () => {
  let tmpDir: string
  let cachePath: string

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(os.tmpdir(), 'claude-cache-'))
    cachePath = path.join(tmpDir, 'aggregate-cache.json')
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('returns an empty object when no cache file exists yet', async () => {
    const entries = await loadCache(cachePath)
    expect(entries).toEqual({})
  })

  it('saves and reloads entries exactly', async () => {
    const entries: Record<string, CacheEntry> = {
      '/fake/sess-1.jsonl': {
        fingerprint: { mtimeMs: 12345, size: 678 },
        parsedFile: {
          sessionId: 'sess-1',
          project: 'demo-project',
          events: [],
          meta: {
            sessionId: 'sess-1',
            project: 'demo-project',
            cwd: '/x',
            gitBranch: 'main',
            firstTimestamp: '2026-07-01T00:00:00.000Z',
            lastTimestamp: '2026-07-01T00:00:00.000Z',
            filePath: '/fake/sess-1.jsonl',
          },
          skippedLines: 0,
        },
      },
    }

    await saveCache(cachePath, entries)
    const reloaded = await loadCache(cachePath)
    expect(reloaded).toEqual(entries)
  })

  it('returns an empty object for a corrupted cache file', async () => {
    const fs = await import('node:fs/promises')
    await fs.writeFile(cachePath, 'not valid json{{{')
    const entries = await loadCache(cachePath)
    expect(entries).toEqual({})
  })
})
