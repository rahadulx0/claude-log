import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'

export interface DiscoveredFile {
  filePath: string
  project: string
  mtimeMs: number
  size: number
}

export async function scanClaudeHome(claudeHome: string): Promise<DiscoveredFile[]> {
  const projectsDir = path.join(claudeHome, 'projects')

  let projectDirs: string[]
  try {
    projectDirs = await readdir(projectsDir)
  } catch {
    return []
  }

  const discovered: DiscoveredFile[] = []

  for (const project of projectDirs) {
    const projectPath = path.join(projectsDir, project)
    let entries: string[]
    try {
      entries = await readdir(projectPath)
    } catch {
      continue
    }

    for (const entry of entries) {
      if (!entry.endsWith('.jsonl')) continue
      const filePath = path.join(projectPath, entry)
      try {
        const stats = await stat(filePath)
        if (!stats.isFile()) continue
        discovered.push({ filePath, project, mtimeMs: stats.mtimeMs, size: stats.size })
      } catch {
        continue
      }
    }
  }

  return discovered
}
