import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import type { ParsedFile } from './types'

export interface CacheEntry {
  fingerprint: { mtimeMs: number; size: number }
  parsedFile: ParsedFile
}

export async function loadCache(cachePath: string): Promise<Record<string, CacheEntry>> {
  try {
    const raw = await readFile(cachePath, 'utf8')
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

export async function saveCache(cachePath: string, entries: Record<string, CacheEntry>): Promise<void> {
  await mkdir(path.dirname(cachePath), { recursive: true })
  await writeFile(cachePath, JSON.stringify(entries), 'utf8')
}
