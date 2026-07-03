import path from 'node:path'
import os from 'node:os'
import { stat } from 'node:fs/promises'
import chokidar, { type FSWatcher } from 'chokidar'
import { scanClaudeHome } from './scanner'
import { parseSessionFile } from './parser'
import { loadCache, saveCache, type CacheEntry } from './cache'
import { buildAggregate, type Aggregate } from './aggregator'
import type { ParsedFile } from './types'
import { resolveClaudeHome } from './claudeHome'

export class Repository {
  private claudeHome: string
  private cachePath: string
  private entries: Record<string, CacheEntry> = {}
  private aggregate: Aggregate = buildAggregate([])
  private unreadableCount = 0
  private listeners = new Set<() => void>()
  private watcher: FSWatcher | null = null
  private initialized = false

  constructor(claudeHome: string, cachePath: string) {
    this.claudeHome = claudeHome
    this.cachePath = cachePath
  }

  async init(): Promise<void> {
    const cached = await loadCache(this.cachePath)
    const discovered = await scanClaudeHome(this.claudeHome)
    const nextEntries: Record<string, CacheEntry> = {}
    this.unreadableCount = 0

    for (const file of discovered) {
      const cachedEntry = cached[file.filePath]
      if (cachedEntry && cachedEntry.fingerprint.mtimeMs === file.mtimeMs && cachedEntry.fingerprint.size === file.size) {
        nextEntries[file.filePath] = cachedEntry
        continue
      }
      try {
        const parsedFile = await parseSessionFile(file.filePath, file.project)
        nextEntries[file.filePath] = { fingerprint: { mtimeMs: file.mtimeMs, size: file.size }, parsedFile }
      } catch {
        this.unreadableCount++
      }
    }

    this.entries = nextEntries
    this.rebuildAggregate()
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return
    await this.init()
    await this.persist()
    this.startWatching()
    this.initialized = true
  }

  async persist(): Promise<void> {
    await saveCache(this.cachePath, this.entries)
  }

  async refreshFile(filePath: string, project: string): Promise<void> {
    try {
      const stats = await stat(filePath)
      const parsedFile = await parseSessionFile(filePath, project)
      this.entries[filePath] = { fingerprint: { mtimeMs: stats.mtimeMs, size: stats.size }, parsedFile }
    } catch {
      delete this.entries[filePath]
      this.unreadableCount++
    }
    this.rebuildAggregate()
    try {
      await this.persist()
    } catch {
      // Persisting the cache to disk is a best-effort optimization for
      // faster restarts; the in-memory aggregate above is already correct,
      // so a write failure here must not crash the process or block listeners.
    }
    for (const listener of this.listeners) listener()
  }

  private rebuildAggregate(): void {
    this.aggregate = buildAggregate(Object.values(this.entries).map((e) => e.parsedFile))
  }

  getAggregate(): Aggregate {
    return this.aggregate
  }

  getParsedFiles(): ParsedFile[] {
    return Object.values(this.entries).map((e) => e.parsedFile)
  }

  getSkippedFileCount(): number {
    return this.unreadableCount
  }

  onUpdate(cb: () => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  startWatching(): void {
    if (this.watcher) return
    const projectsGlob = path.join(this.claudeHome, 'projects', '*', '*.jsonl')
    this.watcher = chokidar.watch(projectsGlob, { ignoreInitial: true })
    this.watcher.on('add', (filePath) => this.refreshFile(filePath, path.basename(path.dirname(filePath))))
    this.watcher.on('change', (filePath) => this.refreshFile(filePath, path.basename(path.dirname(filePath))))
  }

  stopWatching(): void {
    this.watcher?.close()
    this.watcher = null
  }
}

let singleton: Repository | null = null

export function getRepository(): Repository {
  if (!singleton) {
    singleton = new Repository(resolveClaudeHome(), path.join(os.tmpdir(), 'claude-usage-dashboard-cache.json'))
  }
  return singleton
}
