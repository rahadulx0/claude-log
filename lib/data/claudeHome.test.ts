import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { resolveClaudeHome } from './claudeHome'
import os from 'node:os'
import path from 'node:path'

describe('resolveClaudeHome', () => {
  const original = process.env.CLAUDE_DASHBOARD_HOME

  afterEach(() => {
    if (original === undefined) delete process.env.CLAUDE_DASHBOARD_HOME
    else process.env.CLAUDE_DASHBOARD_HOME = original
  })

  it('uses CLAUDE_DASHBOARD_HOME when set', () => {
    process.env.CLAUDE_DASHBOARD_HOME = '/tmp/fake-claude-home'
    expect(resolveClaudeHome()).toBe('/tmp/fake-claude-home')
  })

  it('defaults to ~/.claude when unset', () => {
    delete process.env.CLAUDE_DASHBOARD_HOME
    expect(resolveClaudeHome()).toBe(path.join(os.homedir(), '.claude'))
  })
})
