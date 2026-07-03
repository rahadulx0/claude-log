import os from 'node:os'
import path from 'node:path'

export function resolveClaudeHome(): string {
  const override = process.env.CLAUDE_DASHBOARD_HOME
  if (override) return override
  return path.join(os.homedir(), '.claude')
}
