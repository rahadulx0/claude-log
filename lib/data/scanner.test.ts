import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { scanClaudeHome } from './scanner'

describe('scanClaudeHome', () => {
  let tmpHome: string

  beforeEach(() => {
    tmpHome = mkdtempSync(path.join(os.tmpdir(), 'claude-home-'))
    mkdirSync(path.join(tmpHome, 'projects', '-Users-x-demo-project'), { recursive: true })
    mkdirSync(path.join(tmpHome, 'projects', '-Users-x-other-project'), { recursive: true })
    writeFileSync(path.join(tmpHome, 'projects', '-Users-x-demo-project', 'sess-1.jsonl'), '{}\n')
    writeFileSync(path.join(tmpHome, 'projects', '-Users-x-other-project', 'sess-2.jsonl'), '{}\n')
    // non-jsonl file must be ignored
    writeFileSync(path.join(tmpHome, 'projects', '-Users-x-demo-project', 'notes.txt'), 'ignore me')
  })

  afterEach(() => {
    rmSync(tmpHome, { recursive: true, force: true })
  })

  it('discovers only .jsonl files with their project name, mtime, and size', async () => {
    const files = await scanClaudeHome(tmpHome)
    expect(files).toHaveLength(2)
    const projects = files.map((f) => f.project).sort()
    expect(projects).toEqual(['-Users-x-demo-project', '-Users-x-other-project'])
    for (const f of files) {
      expect(f.filePath.endsWith('.jsonl')).toBe(true)
      expect(f.size).toBeGreaterThan(0)
      expect(f.mtimeMs).toBeGreaterThan(0)
    }
  })

  it('returns an empty array when the projects directory does not exist', async () => {
    const emptyHome = mkdtempSync(path.join(os.tmpdir(), 'claude-home-empty-'))
    const files = await scanClaudeHome(emptyHome)
    expect(files).toEqual([])
    rmSync(emptyHome, { recursive: true, force: true })
  })
})
