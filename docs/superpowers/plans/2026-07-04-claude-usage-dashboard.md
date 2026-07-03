# Claude Usage Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local Next.js app that scans `~/.claude`, aggregates usage/token/cost statistics across every project and session on the device, and displays them in a responsive, dark-mode-first dashboard that updates live as new data is written.

**Architecture:** A framework-agnostic data layer (`lib/data/*`) scans and parses `.jsonl` session files, builds an in-memory aggregate with an on-disk fingerprint cache for fast restarts, and watches for file changes via chokidar. A singleton `Repository` owns this state. Next.js Route Handlers under `app/api/*` expose it as JSON (plus one SSE endpoint), and App Router pages render it with Tailwind/shadcn/Recharts, using SWR + the SSE stream for live updates.

**Tech Stack:** Next.js 15 (App Router, TypeScript), Tailwind CSS, shadcn/ui, Recharts, SWR, chokidar, Vitest, `@tanstack/react-virtual`, `next-themes`.

## Global Constraints

- App runs **locally only** — bind to loopback, never deployed to a cloud platform (source spec, "Runtime" decision).
- `~/.claude` path is resolved through `lib/data/claudeHome.ts`, overridable via `CLAUDE_DASHBOARD_HOME` env var — **tests must never touch the real `~/.claude` directory** (spec, "Testing").
- Cost is always labeled "estimated" in the UI; no plan-type toggle in v1 (spec, "Decisions" #3, "Out of scope").
- A malformed `.jsonl` line must be skipped (not crash the file's parse); an unreadable file/dir must be skipped with a non-blocking count surfaced to the UI (spec, "Error handling").
- Dark mode is the default theme; light mode is available via toggle (spec, "UI").
- Individual session files are assumed small (currently under ~550KB) — on change, a file is fully re-parsed rather than tailed by byte offset (spec, "Decisions" #4).

---

### Task 1: Project scaffolding

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `.gitignore`, `vitest.config.ts`, `components.json` (shadcn)

**Interfaces:**
- Produces: a running Next.js dev server at `http://localhost:3000` with Tailwind working, shadcn/ui initialized, and Vitest wired up to run `*.test.ts(x)` files.

- [ ] **Step 1: Scaffold Next.js app**

Run in `/Users/rahadul/Documents/Claude Tracker`:

```bash
npx --yes create-next-app@latest . --typescript --tailwind --eslint --app --src-dir=false --import-alias "@/*" --use-npm --no-turbopack --yes
```

If the directory-not-empty prompt appears (because of `docs/` and `.git/`), pass `--yes` (already included) so it proceeds without asking.

- [ ] **Step 2: Install runtime dependencies**

```bash
npm install swr recharts chokidar next-themes @tanstack/react-virtual clsx
```

- [ ] **Step 3: Install dev/test dependencies**

```bash
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom
```

- [ ] **Step 4: Add Vitest config**

Create `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['lib/**/*.test.ts', 'app/**/*.test.ts', 'app/**/*.test.tsx'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, '.') },
  },
})
```

Add to `package.json` `"scripts"`: `"test": "vitest run"`.

- [ ] **Step 5: Verify dev server boots**

```bash
npm run build
```

Expected: build succeeds with the default Next.js starter page.

- [ ] **Step 6: Initialize shadcn/ui**

```bash
npx --yes shadcn@latest init -d
npx --yes shadcn@latest add button card table badge input select separator skeleton
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Scaffold Next.js app with Tailwind, shadcn/ui, and Vitest"
```

---

### Task 2: `claudeHome` resolver and shared types

**Files:**
- Create: `lib/data/claudeHome.ts`
- Create: `lib/data/types.ts`
- Test: `lib/data/claudeHome.test.ts`

**Interfaces:**
- Produces:
  - `resolveClaudeHome(): string` — absolute path to the `.claude` dir, from `CLAUDE_DASHBOARD_HOME` env var if set, else `path.join(os.homedir(), '.claude')`.
  - `UsageTokens { inputTokens: number; outputTokens: number; cacheCreationInputTokens: number; cacheReadInputTokens: number }`
  - `AssistantEvent { type: 'assistant'; sessionId: string; project: string; cwd: string | null; model: string; timestamp: string; tokens: UsageTokens; serviceTier: string | null }`
  - `SessionMeta { sessionId: string; project: string; cwd: string | null; gitBranch: string | null; firstTimestamp: string; lastTimestamp: string; filePath: string }`
  - `ParsedFile { sessionId: string; project: string; events: AssistantEvent[]; meta: SessionMeta; skippedLines: number }`
  - `Totals { inputTokens: number; outputTokens: number; cacheCreationInputTokens: number; cacheReadInputTokens: number; cost: number; events: number }`

- [ ] **Step 1: Write the failing test**

`lib/data/claudeHome.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/data/claudeHome.test.ts`
Expected: FAIL — `./claudeHome` module not found.

- [ ] **Step 3: Write `lib/data/types.ts`**

```ts
export interface UsageTokens {
  inputTokens: number
  outputTokens: number
  cacheCreationInputTokens: number
  cacheReadInputTokens: number
}

export interface AssistantEvent {
  type: 'assistant'
  sessionId: string
  project: string
  cwd: string | null
  model: string
  timestamp: string
  tokens: UsageTokens
  serviceTier: string | null
}

export interface SessionMeta {
  sessionId: string
  project: string
  cwd: string | null
  gitBranch: string | null
  firstTimestamp: string
  lastTimestamp: string
  filePath: string
}

export interface ParsedFile {
  sessionId: string
  project: string
  events: AssistantEvent[]
  meta: SessionMeta
  skippedLines: number
}

export interface Totals {
  inputTokens: number
  outputTokens: number
  cacheCreationInputTokens: number
  cacheReadInputTokens: number
  cost: number
  events: number
}

export function emptyTotals(): Totals {
  return { inputTokens: 0, outputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, cost: 0, events: 0 }
}

export function addTotals(a: Totals, b: Totals): Totals {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheCreationInputTokens: a.cacheCreationInputTokens + b.cacheCreationInputTokens,
    cacheReadInputTokens: a.cacheReadInputTokens + b.cacheReadInputTokens,
    cost: a.cost + b.cost,
    events: a.events + b.events,
  }
}
```

- [ ] **Step 4: Write `lib/data/claudeHome.ts`**

```ts
import os from 'node:os'
import path from 'node:path'

export function resolveClaudeHome(): string {
  const override = process.env.CLAUDE_DASHBOARD_HOME
  if (override) return override
  return path.join(os.homedir(), '.claude')
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run lib/data/claudeHome.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 6: Commit**

```bash
git add lib/data/claudeHome.ts lib/data/claudeHome.test.ts lib/data/types.ts
git commit -m "Add claudeHome resolver and shared data types"
```

---

### Task 3: `parser.ts` — stream-parse a session `.jsonl` file

**Files:**
- Create: `lib/data/parser.ts`
- Test: `lib/data/parser.test.ts`
- Test fixtures: `lib/data/__fixtures__/session-basic.jsonl`, `lib/data/__fixtures__/session-with-bad-line.jsonl`

**Interfaces:**
- Consumes: `ParsedFile`, `AssistantEvent`, `UsageTokens` from `./types`
- Produces: `parseSessionFile(filePath: string, project: string): Promise<ParsedFile>`

- [ ] **Step 1: Add fixture files**

`lib/data/__fixtures__/session-basic.jsonl` (modeled on real event shapes inspected on-machine):

```
{"type":"mode","mode":"normal","sessionId":"sess-1"}
{"parentUuid":null,"isSidechain":false,"message":{"model":"claude-opus-4-8","id":"msg_1","type":"message","role":"assistant","content":[],"usage":{"input_tokens":100,"output_tokens":50,"cache_creation_input_tokens":10,"cache_read_input_tokens":5,"service_tier":"standard"}},"type":"assistant","uuid":"u1","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-1","cwd":"/Users/rahadul/Documents/demo-project","gitBranch":"main"}
{"parentUuid":"u1","isSidechain":false,"message":{"model":"claude-opus-4-8","id":"msg_2","type":"message","role":"assistant","content":[],"usage":{"input_tokens":200,"output_tokens":80,"cache_creation_input_tokens":0,"cache_read_input_tokens":100,"service_tier":"standard"}},"type":"assistant","uuid":"u2","timestamp":"2026-07-01T10:05:00.000Z","sessionId":"sess-1","cwd":"/Users/rahadul/Documents/demo-project","gitBranch":"main"}
{"type":"user","message":{"role":"user","content":"hi"},"sessionId":"sess-1","timestamp":"2026-07-01T09:59:00.000Z"}
```

`lib/data/__fixtures__/session-with-bad-line.jsonl`:

```
{"type":"mode","mode":"normal","sessionId":"sess-2"}
{this is not valid json
{"parentUuid":null,"isSidechain":false,"message":{"model":"claude-sonnet-5","id":"msg_1","type":"message","role":"assistant","content":[],"usage":{"input_tokens":10,"output_tokens":5,"cache_creation_input_tokens":0,"cache_read_input_tokens":0,"service_tier":"standard"}},"type":"assistant","uuid":"u1","timestamp":"2026-07-02T08:00:00.000Z","sessionId":"sess-2","cwd":"/Users/rahadul/Documents/demo-project","gitBranch":"main"}
```

- [ ] **Step 2: Write the failing test**

`lib/data/parser.test.ts`:

```ts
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
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run lib/data/parser.test.ts`
Expected: FAIL — `./parser` module not found.

- [ ] **Step 4: Write `lib/data/parser.ts`**

```ts
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import type { AssistantEvent, ParsedFile } from './types'

export async function parseSessionFile(filePath: string, project: string): Promise<ParsedFile> {
  const events: AssistantEvent[] = []
  let sessionId = ''
  let cwd: string | null = null
  let gitBranch: string | null = null
  let firstTimestamp: string | null = null
  let lastTimestamp: string | null = null
  let skippedLines = 0

  const rl = createInterface({ input: createReadStream(filePath, 'utf8'), crlfDelay: Infinity })

  for await (const line of rl) {
    const trimmed = line.trim()
    if (!trimmed) continue

    let obj: any
    try {
      obj = JSON.parse(trimmed)
    } catch {
      skippedLines++
      continue
    }

    if (typeof obj.sessionId === 'string') sessionId = obj.sessionId
    if (typeof obj.cwd === 'string') cwd = obj.cwd
    if (typeof obj.gitBranch === 'string') gitBranch = obj.gitBranch
    if (typeof obj.timestamp === 'string') {
      if (!firstTimestamp || obj.timestamp < firstTimestamp) firstTimestamp = obj.timestamp
      if (!lastTimestamp || obj.timestamp > lastTimestamp) lastTimestamp = obj.timestamp
    }

    if (obj.type === 'assistant' && obj.message?.usage) {
      const u = obj.message.usage
      events.push({
        type: 'assistant',
        sessionId: obj.sessionId ?? sessionId,
        project,
        cwd: obj.cwd ?? cwd,
        model: obj.message.model ?? 'unknown',
        timestamp: obj.timestamp,
        tokens: {
          inputTokens: u.input_tokens ?? 0,
          outputTokens: u.output_tokens ?? 0,
          cacheCreationInputTokens: u.cache_creation_input_tokens ?? 0,
          cacheReadInputTokens: u.cache_read_input_tokens ?? 0,
        },
        serviceTier: u.service_tier ?? null,
      })
    }
  }

  return {
    sessionId,
    project,
    events,
    meta: {
      sessionId,
      project,
      cwd,
      gitBranch,
      firstTimestamp: firstTimestamp ?? '',
      lastTimestamp: lastTimestamp ?? '',
      filePath,
    },
    skippedLines,
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run lib/data/parser.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 6: Commit**

```bash
git add lib/data/parser.ts lib/data/parser.test.ts "lib/data/__fixtures__"
git commit -m "Add session .jsonl parser with malformed-line handling"
```

---

### Task 4: `pricing.ts` — model pricing table and cost estimation

**Files:**
- Create: `lib/data/pricing.ts`
- Test: `lib/data/pricing.test.ts`

**Interfaces:**
- Consumes: `UsageTokens` from `./types`
- Produces: `estimateCost(model: string, tokens: UsageTokens): number`, `PRICING_TABLE: Record<string, ModelPricing>`

- [ ] **Step 1: Write the failing test**

`lib/data/pricing.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { estimateCost } from './pricing'

describe('estimateCost', () => {
  it('computes cost from published per-token rates for a known model', () => {
    const cost = estimateCost('claude-sonnet-5', {
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 0,
    })
    // $3 input + $15 output per published Sonnet rates
    expect(cost).toBeCloseTo(18, 5)
  })

  it('falls back to a default rate for an unrecognized model', () => {
    const known = estimateCost('claude-sonnet-5', { inputTokens: 1000, outputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 })
    const unknown = estimateCost('some-future-model-xyz', { inputTokens: 1000, outputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 })
    expect(unknown).toBeCloseTo(known, 10)
  })

  it('returns 0 for all-zero usage', () => {
    expect(estimateCost('claude-opus-4-8', { inputTokens: 0, outputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 })).toBe(0)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/data/pricing.test.ts`
Expected: FAIL — `./pricing` module not found.

- [ ] **Step 3: Write `lib/data/pricing.ts`**

```ts
import type { UsageTokens } from './types'

export interface ModelPricing {
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
}

function perMillion(input: number, output: number, cacheWrite: number, cacheRead: number): ModelPricing {
  return { input: input / 1_000_000, output: output / 1_000_000, cacheWrite: cacheWrite / 1_000_000, cacheRead: cacheRead / 1_000_000 }
}

export const PRICING_TABLE: Record<string, ModelPricing> = {
  'claude-opus-4-8': perMillion(15, 75, 18.75, 1.5),
  'claude-sonnet-5': perMillion(3, 15, 3.75, 0.3),
  'claude-haiku-4-5-20251001': perMillion(1, 5, 1.25, 0.1),
}

const DEFAULT_MODEL = 'claude-sonnet-5'

export function estimateCost(model: string, tokens: UsageTokens): number {
  const rates = PRICING_TABLE[model] ?? PRICING_TABLE[DEFAULT_MODEL]
  return (
    tokens.inputTokens * rates.input +
    tokens.outputTokens * rates.output +
    tokens.cacheCreationInputTokens * rates.cacheWrite +
    tokens.cacheReadInputTokens * rates.cacheRead
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/data/pricing.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/data/pricing.ts lib/data/pricing.test.ts
git commit -m "Add per-model pricing table and cost estimation"
```

---

### Task 5: `aggregator.ts` — build rollups from parsed files

**Files:**
- Create: `lib/data/aggregator.ts`
- Test: `lib/data/aggregator.test.ts`

**Interfaces:**
- Consumes: `ParsedFile`, `Totals`, `emptyTotals`, `addTotals` from `./types`; `estimateCost` from `./pricing`
- Produces:
  - `SessionSummary extends Totals { sessionId: string; project: string; cwd: string | null; firstTimestamp: string; lastTimestamp: string; filePath: string; models: string[] }`
  - `Aggregate { totals: Totals; byDay: Record<string, Totals>; byProject: Record<string, Totals>; byModel: Record<string, Totals>; bySession: Record<string, SessionSummary>; skippedLines: number }`
  - `buildAggregate(files: ParsedFile[]): Aggregate` — pure function, single pass, used by both the repository and directly in tests.

- [ ] **Step 1: Write the failing test**

`lib/data/aggregator.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { buildAggregate } from './aggregator'
import type { ParsedFile } from './types'

function makeFile(overrides: Partial<ParsedFile>): ParsedFile {
  return {
    sessionId: 'sess-1',
    project: 'demo-project',
    events: [],
    meta: {
      sessionId: 'sess-1',
      project: 'demo-project',
      cwd: '/Users/x/demo-project',
      gitBranch: 'main',
      firstTimestamp: '2026-07-01T10:00:00.000Z',
      lastTimestamp: '2026-07-01T10:05:00.000Z',
      filePath: '/fake/sess-1.jsonl',
    },
    skippedLines: 0,
    ...overrides,
  }
}

describe('buildAggregate', () => {
  it('sums totals, by-day, by-project, by-model, and by-session across files', () => {
    const files: ParsedFile[] = [
      makeFile({
        sessionId: 'sess-1',
        events: [
          { type: 'assistant', sessionId: 'sess-1', project: 'demo-project', cwd: null, model: 'claude-opus-4-8', timestamp: '2026-07-01T10:00:00.000Z', tokens: { inputTokens: 100, outputTokens: 50, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 }, serviceTier: 'standard' },
        ],
      }),
      makeFile({
        sessionId: 'sess-2',
        meta: { sessionId: 'sess-2', project: 'demo-project', cwd: '/Users/x/demo-project', gitBranch: 'main', firstTimestamp: '2026-07-02T09:00:00.000Z', lastTimestamp: '2026-07-02T09:00:00.000Z', filePath: '/fake/sess-2.jsonl' },
        events: [
          { type: 'assistant', sessionId: 'sess-2', project: 'demo-project', cwd: null, model: 'claude-sonnet-5', timestamp: '2026-07-02T09:00:00.000Z', tokens: { inputTokens: 200, outputTokens: 20, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 }, serviceTier: 'standard' },
        ],
      }),
    ]

    const agg = buildAggregate(files)

    expect(agg.totals.inputTokens).toBe(300)
    expect(agg.totals.outputTokens).toBe(70)
    expect(agg.totals.events).toBe(2)
    expect(agg.byDay['2026-07-01'].inputTokens).toBe(100)
    expect(agg.byDay['2026-07-02'].inputTokens).toBe(200)
    expect(agg.byProject['demo-project'].events).toBe(2)
    expect(agg.byModel['claude-opus-4-8'].outputTokens).toBe(50)
    expect(agg.byModel['claude-sonnet-5'].outputTokens).toBe(20)
    expect(agg.bySession['sess-1'].events).toBe(1)
    expect(agg.bySession['sess-2'].models).toEqual(['claude-sonnet-5'])
    expect(agg.totals.cost).toBeGreaterThan(0)
  })

  it('sums skippedLines across files and returns zeroed totals for an empty input', () => {
    const agg = buildAggregate([])
    expect(agg.totals.events).toBe(0)
    expect(agg.totals.cost).toBe(0)
    expect(agg.skippedLines).toBe(0)
    expect(Object.keys(agg.byDay)).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/data/aggregator.test.ts`
Expected: FAIL — `./aggregator` module not found.

- [ ] **Step 3: Write `lib/data/aggregator.ts`**

```ts
import type { ParsedFile, Totals, AssistantEvent } from './types'
import { emptyTotals, addTotals } from './types'
import { estimateCost } from './pricing'

export interface SessionSummary extends Totals {
  sessionId: string
  project: string
  cwd: string | null
  firstTimestamp: string
  lastTimestamp: string
  filePath: string
  models: string[]
}

export interface Aggregate {
  totals: Totals
  byDay: Record<string, Totals>
  byProject: Record<string, Totals>
  byModel: Record<string, Totals>
  bySession: Record<string, SessionSummary>
  skippedLines: number
}

function eventTotals(event: AssistantEvent): Totals {
  return {
    inputTokens: event.tokens.inputTokens,
    outputTokens: event.tokens.outputTokens,
    cacheCreationInputTokens: event.tokens.cacheCreationInputTokens,
    cacheReadInputTokens: event.tokens.cacheReadInputTokens,
    cost: estimateCost(event.model, event.tokens),
    events: 1,
  }
}

function addInto(map: Record<string, Totals>, key: string, delta: Totals) {
  map[key] = addTotals(map[key] ?? emptyTotals(), delta)
}

export function buildAggregate(files: ParsedFile[]): Aggregate {
  const totals: Totals = emptyTotals()
  const byDay: Record<string, Totals> = {}
  const byProject: Record<string, Totals> = {}
  const byModel: Record<string, Totals> = {}
  const bySession: Record<string, SessionSummary> = {}
  let skippedLines = 0

  for (const file of files) {
    skippedLines += file.skippedLines
    const modelsInSession = new Set<string>()
    let sessionTotals = emptyTotals()

    for (const event of file.events) {
      const delta = eventTotals(event)
      Object.assign(totals, addTotals(totals, delta))
      const day = event.timestamp.slice(0, 10)
      if (day) addInto(byDay, day, delta)
      addInto(byProject, file.project, delta)
      addInto(byModel, event.model, delta)
      modelsInSession.add(event.model)
      sessionTotals = addTotals(sessionTotals, delta)
    }

    bySession[file.sessionId] = {
      ...sessionTotals,
      sessionId: file.sessionId,
      project: file.project,
      cwd: file.meta.cwd,
      firstTimestamp: file.meta.firstTimestamp,
      lastTimestamp: file.meta.lastTimestamp,
      filePath: file.meta.filePath,
      models: Array.from(modelsInSession),
    }
  }

  return { totals, byDay, byProject, byModel, bySession, skippedLines }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/data/aggregator.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/data/aggregator.ts lib/data/aggregator.test.ts
git commit -m "Add pure aggregator building rollups from parsed session files"
```

---

### Task 6: `scanner.ts` — discover session files under `~/.claude`

**Files:**
- Create: `lib/data/scanner.ts`
- Test: `lib/data/scanner.test.ts`

**Interfaces:**
- Produces: `DiscoveredFile { filePath: string; project: string; mtimeMs: number; size: number }`, `scanClaudeHome(claudeHome: string): Promise<DiscoveredFile[]>`

- [ ] **Step 1: Write the failing test**

`lib/data/scanner.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/data/scanner.test.ts`
Expected: FAIL — `./scanner` module not found.

- [ ] **Step 3: Write `lib/data/scanner.ts`**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/data/scanner.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/data/scanner.ts lib/data/scanner.test.ts
git commit -m "Add scanner to discover session .jsonl files under ~/.claude"
```

---

### Task 7: `cache.ts` — on-disk fingerprint cache for parsed files

**Files:**
- Create: `lib/data/cache.ts`
- Test: `lib/data/cache.test.ts`

**Interfaces:**
- Consumes: `ParsedFile` from `./types`
- Produces:
  - `CacheEntry { fingerprint: { mtimeMs: number; size: number }; parsedFile: ParsedFile }`
  - `loadCache(cachePath: string): Promise<Record<string, CacheEntry>>` — returns `{}` if the file doesn't exist or fails to parse
  - `saveCache(cachePath: string, entries: Record<string, CacheEntry>): Promise<void>`

- [ ] **Step 1: Write the failing test**

`lib/data/cache.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/data/cache.test.ts`
Expected: FAIL — `./cache` module not found.

- [ ] **Step 3: Write `lib/data/cache.ts`**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/data/cache.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/data/cache.ts lib/data/cache.test.ts
git commit -m "Add on-disk fingerprint cache for parsed session files"
```

---

### Task 8: `repository.ts` — stateful singleton wiring scan + cache + parse + watch

**Files:**
- Create: `lib/data/repository.ts`
- Test: `lib/data/repository.test.ts`

**Interfaces:**
- Consumes: `scanClaudeHome` (`./scanner`), `parseSessionFile` (`./parser`), `loadCache`/`saveCache`/`CacheEntry` (`./cache`), `buildAggregate`/`Aggregate` (`./aggregator`), `ParsedFile` (`./types`)
- Produces:
  - `class Repository { constructor(claudeHome: string, cachePath: string); init(): Promise<void>; getAggregate(): Aggregate; getParsedFiles(): ParsedFile[]; getSkippedFileCount(): number; onUpdate(cb: () => void): () => void; startWatching(): void; stopWatching(): void }`
  - `getRepository(): Repository` — process-wide singleton using default `resolveClaudeHome()` and a cache path of `path.join(os.tmpdir(), 'claude-usage-dashboard-cache.json')`, used by API routes.

- [ ] **Step 1: Write the failing test**

`lib/data/repository.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/data/repository.test.ts`
Expected: FAIL — `./repository` module not found.

- [ ] **Step 3: Write `lib/data/repository.ts`**

```ts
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
    await this.persist()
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/data/repository.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/data/repository.ts lib/data/repository.test.ts
git commit -m "Add Repository singleton wiring scan, cache, parse, and watch"
```

---

### Task 9: `queries.ts` — shape aggregate data for API responses

**Files:**
- Create: `lib/data/queries.ts`
- Test: `lib/data/queries.test.ts`

**Interfaces:**
- Consumes: `Aggregate`, `SessionSummary` (`./aggregator`), `ParsedFile` (`./types`)
- Produces:
  - `getSummary(agg: Aggregate): { totals: Totals; projectCount: number; sessionCount: number; modelCount: number; cacheHitRate: number }`
  - `getTimeseries(agg: Aggregate, granularity: 'day' | 'week' | 'month'): Array<{ period: string } & Totals>`
  - `getProjectBreakdown(agg: Aggregate): Array<{ project: string } & Totals>`
  - `getModelBreakdown(agg: Aggregate): Array<{ model: string } & Totals>`
  - `SessionFilter { project?: string; model?: string; from?: string; to?: string; search?: string; sortBy?: 'lastTimestamp' | 'cost' | 'events'; sortDir?: 'asc' | 'desc'; page?: number; pageSize?: number }`
  - `getSessions(agg: Aggregate, filter: SessionFilter): { items: SessionSummary[]; total: number }`
  - `getSessionDetail(files: ParsedFile[], sessionId: string): ParsedFile | null`

- [ ] **Step 1: Write the failing test**

`lib/data/queries.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { buildAggregate } from './aggregator'
import { getSummary, getTimeseries, getProjectBreakdown, getModelBreakdown, getSessions, getSessionDetail } from './queries'
import type { ParsedFile } from './types'

function file(sessionId: string, project: string, model: string, day: string, inputTokens: number): ParsedFile {
  const timestamp = `${day}T10:00:00.000Z`
  return {
    sessionId,
    project,
    events: [{ type: 'assistant', sessionId, project, cwd: null, model, timestamp, tokens: { inputTokens, outputTokens: 1, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 }, serviceTier: 'standard' }],
    meta: { sessionId, project, cwd: `/x/${project}`, gitBranch: 'main', firstTimestamp: timestamp, lastTimestamp: timestamp, filePath: `/fake/${sessionId}.jsonl` },
    skippedLines: 0,
  }
}

const files: ParsedFile[] = [
  file('sess-1', 'proj-a', 'claude-opus-4-8', '2026-07-01', 100),
  file('sess-2', 'proj-b', 'claude-sonnet-5', '2026-07-02', 200),
]
const agg = buildAggregate(files)

describe('queries', () => {
  it('getSummary counts projects, sessions, models', () => {
    const summary = getSummary(agg)
    expect(summary.projectCount).toBe(2)
    expect(summary.sessionCount).toBe(2)
    expect(summary.modelCount).toBe(2)
    expect(summary.totals.inputTokens).toBe(300)
  })

  it('getTimeseries returns one entry per day sorted ascending', () => {
    const series = getTimeseries(agg, 'day')
    expect(series.map((s) => s.period)).toEqual(['2026-07-01', '2026-07-02'])
  })

  it('getProjectBreakdown and getModelBreakdown list every key', () => {
    expect(getProjectBreakdown(agg).map((p) => p.project).sort()).toEqual(['proj-a', 'proj-b'])
    expect(getModelBreakdown(agg).map((m) => m.model).sort()).toEqual(['claude-opus-4-8', 'claude-sonnet-5'])
  })

  it('getSessions filters by project and paginates', () => {
    const result = getSessions(agg, { project: 'proj-a', page: 1, pageSize: 10 })
    expect(result.total).toBe(1)
    expect(result.items[0].sessionId).toBe('sess-1')
  })

  it('getSessionDetail finds a parsed file by sessionId or returns null', () => {
    expect(getSessionDetail(files, 'sess-2')?.project).toBe('proj-b')
    expect(getSessionDetail(files, 'nope')).toBeNull()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/data/queries.test.ts`
Expected: FAIL — `./queries` module not found.

- [ ] **Step 3: Write `lib/data/queries.ts`**

```ts
import type { Aggregate, SessionSummary } from './aggregator'
import type { ParsedFile, Totals } from './types'
import { emptyTotals } from './types'

export function getSummary(agg: Aggregate) {
  const cacheReadTokens = agg.totals.cacheReadInputTokens
  const cacheWriteTokens = agg.totals.cacheCreationInputTokens
  const cacheHitRate = cacheReadTokens + cacheWriteTokens > 0 ? cacheReadTokens / (cacheReadTokens + cacheWriteTokens) : 0

  return {
    totals: agg.totals,
    projectCount: Object.keys(agg.byProject).length,
    sessionCount: Object.keys(agg.bySession).length,
    modelCount: Object.keys(agg.byModel).length,
    cacheHitRate,
  }
}

function periodKey(day: string, granularity: 'day' | 'week' | 'month'): string {
  if (granularity === 'day') return day
  const date = new Date(`${day}T00:00:00.000Z`)
  if (granularity === 'month') return day.slice(0, 7)
  const dayOfWeek = date.getUTCDay()
  const monday = new Date(date)
  monday.setUTCDate(date.getUTCDate() - ((dayOfWeek + 6) % 7))
  return monday.toISOString().slice(0, 10)
}

export function getTimeseries(agg: Aggregate, granularity: 'day' | 'week' | 'month' = 'day'): Array<{ period: string } & Totals> {
  const buckets: Record<string, Totals> = {}
  for (const [day, totals] of Object.entries(agg.byDay)) {
    const key = periodKey(day, granularity)
    const current = buckets[key] ?? emptyTotals()
    buckets[key] = {
      inputTokens: current.inputTokens + totals.inputTokens,
      outputTokens: current.outputTokens + totals.outputTokens,
      cacheCreationInputTokens: current.cacheCreationInputTokens + totals.cacheCreationInputTokens,
      cacheReadInputTokens: current.cacheReadInputTokens + totals.cacheReadInputTokens,
      cost: current.cost + totals.cost,
      events: current.events + totals.events,
    }
  }
  return Object.entries(buckets)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([period, totals]) => ({ period, ...totals }))
}

export function getProjectBreakdown(agg: Aggregate): Array<{ project: string } & Totals> {
  return Object.entries(agg.byProject).map(([project, totals]) => ({ project, ...totals }))
}

export function getModelBreakdown(agg: Aggregate): Array<{ model: string } & Totals> {
  return Object.entries(agg.byModel).map(([model, totals]) => ({ model, ...totals }))
}

export interface SessionFilter {
  project?: string
  model?: string
  from?: string
  to?: string
  search?: string
  sortBy?: 'lastTimestamp' | 'cost' | 'events'
  sortDir?: 'asc' | 'desc'
  page?: number
  pageSize?: number
}

export function getSessions(agg: Aggregate, filter: SessionFilter = {}): { items: SessionSummary[]; total: number } {
  let items = Object.values(agg.bySession)

  if (filter.project) items = items.filter((s) => s.project === filter.project)
  if (filter.model) items = items.filter((s) => s.models.includes(filter.model!))
  if (filter.from) items = items.filter((s) => s.lastTimestamp >= filter.from!)
  if (filter.to) items = items.filter((s) => s.firstTimestamp <= filter.to!)
  if (filter.search) {
    const needle = filter.search.toLowerCase()
    items = items.filter((s) => s.sessionId.toLowerCase().includes(needle) || s.project.toLowerCase().includes(needle) || (s.cwd ?? '').toLowerCase().includes(needle))
  }

  const sortBy = filter.sortBy ?? 'lastTimestamp'
  const dir = filter.sortDir === 'asc' ? 1 : -1
  items = [...items].sort((a, b) => {
    if (a[sortBy] < b[sortBy]) return -1 * dir
    if (a[sortBy] > b[sortBy]) return 1 * dir
    return 0
  })

  const total = items.length
  const page = filter.page ?? 1
  const pageSize = filter.pageSize ?? 25
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), total }
}

export function getSessionDetail(files: ParsedFile[], sessionId: string): ParsedFile | null {
  return files.find((f) => f.sessionId === sessionId) ?? null
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/data/queries.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/data/queries.ts lib/data/queries.test.ts
git commit -m "Add query layer shaping aggregate data for API responses"
```

---

### Task 10: API routes — summary, timeseries, projects, models, sessions

**Files:**
- Create: `app/api/stats/summary/route.ts`
- Create: `app/api/stats/timeseries/route.ts`
- Create: `app/api/projects/route.ts`
- Create: `app/api/projects/[id]/route.ts`
- Create: `app/api/models/route.ts`
- Create: `app/api/sessions/route.ts`
- Create: `app/api/sessions/[id]/route.ts`
- Test: `app/api/stats/summary/route.test.ts` (representative integration test; same pattern applies to the others, exercised manually per Task 15)

**Interfaces:**
- Consumes: `getRepository` (`@/lib/data/repository`), all functions from `@/lib/data/queries`
- Produces: JSON HTTP responses for each route; all routes call `getRepository()` and lazily `await repo.init()` once (guarded by an `initialized` flag on the repository instance — added in this task) before reading.

- [ ] **Step 1: Add lazy-init guard to `Repository`**

Modify `lib/data/repository.ts`: add `private initialized = false` field, and an `async ensureInitialized(): Promise<void>` method:

```ts
  private initialized = false

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return
    await this.init()
    await this.persist()
    this.startWatching()
    this.initialized = true
  }
```

(Insert this field near the other private fields, and the method after `init()`.)

- [ ] **Step 2: Write the failing test**

`app/api/stats/summary/route.test.ts`:

```ts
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
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run app/api/stats/summary/route.test.ts`
Expected: FAIL — `./route` module not found.

- [ ] **Step 4: Write the route handlers**

`app/api/stats/summary/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSummary } from '@/lib/data/queries'

export async function GET() {
  const repo = getRepository()
  await repo.ensureInitialized()
  return NextResponse.json(getSummary(repo.getAggregate()))
}
```

`app/api/stats/timeseries/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getTimeseries } from '@/lib/data/queries'

export async function GET(request: NextRequest) {
  const repo = getRepository()
  await repo.ensureInitialized()
  const granularity = (request.nextUrl.searchParams.get('granularity') ?? 'day') as 'day' | 'week' | 'month'
  return NextResponse.json(getTimeseries(repo.getAggregate(), granularity))
}
```

`app/api/projects/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getProjectBreakdown } from '@/lib/data/queries'

export async function GET() {
  const repo = getRepository()
  await repo.ensureInitialized()
  return NextResponse.json(getProjectBreakdown(repo.getAggregate()))
}
```

`app/api/projects/[id]/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSessions } from '@/lib/data/queries'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const repo = getRepository()
  await repo.ensureInitialized()
  const sessions = getSessions(repo.getAggregate(), { project: id, pageSize: 1000 })
  return NextResponse.json(sessions)
}
```

`app/api/models/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getModelBreakdown } from '@/lib/data/queries'

export async function GET() {
  const repo = getRepository()
  await repo.ensureInitialized()
  return NextResponse.json(getModelBreakdown(repo.getAggregate()))
}
```

`app/api/sessions/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSessions, type SessionFilter } from '@/lib/data/queries'

export async function GET(request: NextRequest) {
  const repo = getRepository()
  await repo.ensureInitialized()
  const params = request.nextUrl.searchParams
  const filter: SessionFilter = {
    project: params.get('project') ?? undefined,
    model: params.get('model') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    search: params.get('search') ?? undefined,
    sortBy: (params.get('sortBy') as SessionFilter['sortBy']) ?? undefined,
    sortDir: (params.get('sortDir') as SessionFilter['sortDir']) ?? undefined,
    page: params.get('page') ? Number(params.get('page')) : undefined,
    pageSize: params.get('pageSize') ? Number(params.get('pageSize')) : undefined,
  }
  return NextResponse.json(getSessions(repo.getAggregate(), filter))
}
```

`app/api/sessions/[id]/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSessionDetail } from '@/lib/data/queries'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const repo = getRepository()
  await repo.ensureInitialized()
  const detail = getSessionDetail(repo.getParsedFiles(), id)
  if (!detail) return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  return NextResponse.json(detail)
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run app/api/stats/summary/route.test.ts`
Expected: PASS (1 test)

- [ ] **Step 6: Commit**

```bash
git add app/api lib/data/repository.ts
git commit -m "Add REST API routes for summary, timeseries, projects, models, sessions"
```

---

### Task 11: `/api/stream` — SSE endpoint for live updates

**Files:**
- Create: `app/api/stream/route.ts`

**Interfaces:**
- Consumes: `getRepository` (`@/lib/data/repository`)
- Produces: a `GET` handler returning a `text/event-stream` response that emits a `message` event (`data: "update"`) whenever `repository.onUpdate` fires, and a heartbeat comment every 30s to keep the connection alive through proxies/timeouts.

- [ ] **Step 1: Write `app/api/stream/route.ts`**

```ts
import { getRepository } from '@/lib/data/repository'

export const dynamic = 'force-dynamic'

export async function GET() {
  const repo = getRepository()
  await repo.ensureInitialized()

  const encoder = new TextEncoder()
  let unsubscribe: () => void
  let heartbeat: ReturnType<typeof setInterval>

  const stream = new ReadableStream({
    start(controller) {
      unsubscribe = repo.onUpdate(() => {
        controller.enqueue(encoder.encode('data: update\n\n'))
      })
      heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(': heartbeat\n\n'))
      }, 30_000)
    },
    cancel() {
      unsubscribe?.()
      clearInterval(heartbeat)
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
```

- [ ] **Step 2: Verify manually**

Run: `npm run dev`, then in another terminal: `curl -N http://localhost:3000/api/stream`
Expected: connection stays open, printing a `: heartbeat` comment line every 30 seconds without closing.

- [ ] **Step 3: Commit**

```bash
git add app/api/stream/route.ts
git commit -m "Add SSE endpoint pushing live updates from the repository"
```

---

### Task 12: App shell — theme, layout, navigation

**Files:**
- Create: `components/theme-provider.tsx`
- Create: `components/nav.tsx`
- Modify: `app/layout.tsx`
- Modify: `app/globals.css`

**Interfaces:**
- Produces: `<ThemeProvider>` wrapping the app (default `dark`, toggle via `next-themes`'s `useTheme`), a top/side `<Nav>` linking to `/`, `/projects`, `/sessions`, `/models`.

- [ ] **Step 1: Write `components/theme-provider.tsx`**

```tsx
'use client'

import { ThemeProvider as NextThemesProvider } from 'next-themes'
import type { ComponentProps } from 'react'

export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="dark" enableSystem={false} {...props}>
      {children}
    </NextThemesProvider>
  )
}
```

- [ ] **Step 2: Write `components/nav.tsx`**

```tsx
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const LINKS = [
  { href: '/', label: 'Overview' },
  { href: '/projects', label: 'Projects' },
  { href: '/sessions', label: 'Sessions' },
  { href: '/models', label: 'Models' },
]

export function Nav() {
  const pathname = usePathname()
  const { theme, setTheme } = useTheme()

  return (
    <nav className="flex items-center justify-between border-b px-6 py-3">
      <div className="flex items-center gap-6">
        <span className="font-semibold">Claude Usage Dashboard</span>
        <div className="flex gap-4">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn('text-sm text-muted-foreground hover:text-foreground', pathname === link.href && 'text-foreground font-medium')}
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
      <Button variant="outline" size="sm" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {theme === 'dark' ? 'Light mode' : 'Dark mode'}
      </Button>
    </nav>
  )
}
```

- [ ] **Step 3: Modify `app/layout.tsx`**

```tsx
import type { Metadata } from 'next'
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { Nav } from '@/components/nav'

export const metadata: Metadata = {
  title: 'Claude Usage Dashboard',
  description: 'Device-wide Claude Code usage statistics',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <Nav />
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </ThemeProvider>
      </body>
    </html>
  )
}
```

- [ ] **Step 4: Verify manually**

Run: `npm run dev`, open `http://localhost:3000`.
Expected: dark background by default, nav bar with 4 links and a "Light mode" toggle button that switches themes when clicked.

- [ ] **Step 5: Commit**

```bash
git add components/theme-provider.tsx components/nav.tsx app/layout.tsx app/globals.css
git commit -m "Add app shell with dark-mode-default theming and navigation"
```

---

### Task 13: Overview page

**Files:**
- Create: `components/summary-cards.tsx`
- Create: `components/usage-trend-chart.tsx`
- Create: `components/model-share-chart.tsx`
- Create: `components/top-projects-table.tsx`
- Create: `lib/hooks/use-live-swr.ts`
- Modify: `app/page.tsx`

**Interfaces:**
- Consumes: `/api/stats/summary`, `/api/stats/timeseries`, `/api/models`, `/api/projects` via SWR
- Produces: `useLiveSWR<T>(key: string): SWRResponse<T>` — a thin wrapper around `useSWR` that also subscribes to `/api/stream` (via `EventSource`) and calls `mutate()` on every message, so all pages that use it refresh live.

- [ ] **Step 1: Write `lib/hooks/use-live-swr.ts`**

```ts
'use client'

import useSWR, { type SWRResponse } from 'swr'
import { useEffect } from 'react'

const fetcher = (url: string) => fetch(url).then((res) => res.json())

export function useLiveSWR<T>(key: string): SWRResponse<T> {
  const response = useSWR<T>(key, fetcher)

  useEffect(() => {
    const source = new EventSource('/api/stream')
    source.onmessage = () => response.mutate()
    return () => source.close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return response
}
```

- [ ] **Step 2: Write `components/summary-cards.tsx`**

```tsx
'use client'

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface Summary {
  totals: { inputTokens: number; outputTokens: number; cost: number; events: number }
  projectCount: number
  sessionCount: number
  modelCount: number
  cacheHitRate: number
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function SummaryCards() {
  const { data, isLoading } = useLiveSWR<Summary>('/api/stats/summary')

  const cards = [
    { label: 'Input tokens', value: data ? formatTokens(data.totals.inputTokens) : '—' },
    { label: 'Output tokens', value: data ? formatTokens(data.totals.outputTokens) : '—' },
    { label: 'Estimated cost', value: data ? `$${data.totals.cost.toFixed(2)}` : '—' },
    { label: 'Sessions', value: data ? String(data.sessionCount) : '—' },
    { label: 'Projects', value: data ? String(data.projectCount) : '—' },
    { label: 'Cache hit rate', value: data ? `${(data.cacheHitRate * 100).toFixed(0)}%` : '—' },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-normal text-muted-foreground">{card.label}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{isLoading ? '…' : card.value}</CardContent>
        </Card>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Write `components/usage-trend-chart.tsx`**

```tsx
'use client'

import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface TimeseriesPoint {
  period: string
  inputTokens: number
  outputTokens: number
}

export function UsageTrendChart() {
  const { data } = useLiveSWR<TimeseriesPoint[]>('/api/stats/timeseries?granularity=day')

  return (
    <Card>
      <CardHeader>
        <CardTitle>Daily token usage</CardTitle>
      </CardHeader>
      <CardContent className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data ?? []}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
            <XAxis dataKey="period" fontSize={12} />
            <YAxis fontSize={12} />
            <Tooltip />
            <Area type="monotone" dataKey="inputTokens" stackId="1" stroke="#8884d8" fill="#8884d8" fillOpacity={0.4} name="Input tokens" />
            <Area type="monotone" dataKey="outputTokens" stackId="1" stroke="#82ca9d" fill="#82ca9d" fillOpacity={0.4} name="Output tokens" />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
```

- [ ] **Step 4: Write `components/model-share-chart.tsx`**

```tsx
'use client'

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface ModelBreakdown {
  model: string
  inputTokens: number
  outputTokens: number
}

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#0088FE']

export function ModelShareChart() {
  const { data } = useLiveSWR<ModelBreakdown[]>('/api/models')
  const chartData = (data ?? []).map((m) => ({ name: m.model, value: m.inputTokens + m.outputTokens }))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Token share by model</CardTitle>
      </CardHeader>
      <CardContent className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90}>
              {chartData.map((_, index) => (
                <Cell key={index} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
```

- [ ] **Step 5: Write `components/top-projects-table.tsx`**

```tsx
'use client'

import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface ProjectBreakdown {
  project: string
  inputTokens: number
  outputTokens: number
  cost: number
  events: number
}

export function TopProjectsTable() {
  const { data } = useLiveSWR<ProjectBreakdown[]>('/api/projects')
  const top = [...(data ?? [])].sort((a, b) => b.cost - a.cost).slice(0, 10)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Top projects</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Input tokens</TableHead>
              <TableHead>Output tokens</TableHead>
              <TableHead>Estimated cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {top.map((p) => (
              <TableRow key={p.project}>
                <TableCell>
                  <Link href={`/projects/${encodeURIComponent(p.project)}`} className="hover:underline">
                    {p.project}
                  </Link>
                </TableCell>
                <TableCell>{p.inputTokens.toLocaleString()}</TableCell>
                <TableCell>{p.outputTokens.toLocaleString()}</TableCell>
                <TableCell>${p.cost.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
```

- [ ] **Step 6: Write `app/page.tsx`**

```tsx
import { SummaryCards } from '@/components/summary-cards'
import { UsageTrendChart } from '@/components/usage-trend-chart'
import { ModelShareChart } from '@/components/model-share-chart'
import { TopProjectsTable } from '@/components/top-projects-table'

export default function OverviewPage() {
  return (
    <div className="flex flex-col gap-6">
      <SummaryCards />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <UsageTrendChart />
        <ModelShareChart />
      </div>
      <TopProjectsTable />
    </div>
  )
}
```

- [ ] **Step 7: Verify manually**

Run: `npm run dev`, open `http://localhost:3000`.
Expected: summary cards populate with real numbers from `~/.claude`, trend chart and pie chart render, top projects table lists real project names linking to `/projects/<name>`.

- [ ] **Step 8: Commit**

```bash
git add components/summary-cards.tsx components/usage-trend-chart.tsx components/model-share-chart.tsx components/top-projects-table.tsx lib/hooks/use-live-swr.ts app/page.tsx
git commit -m "Add overview dashboard page with live-updating cards and charts"
```

---

### Task 14: Projects pages

**Files:**
- Create: `app/projects/page.tsx`
- Create: `app/projects/[id]/page.tsx`

**Interfaces:**
- Consumes: `/api/projects`, `/api/projects/[id]` via `useLiveSWR`

- [ ] **Step 1: Write `app/projects/page.tsx`**

```tsx
'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface ProjectBreakdown {
  project: string
  inputTokens: number
  outputTokens: number
  cost: number
  events: number
}

export default function ProjectsPage() {
  const { data } = useLiveSWR<ProjectBreakdown[]>('/api/projects')
  const [search, setSearch] = useState('')

  const rows = (data ?? [])
    .filter((p) => p.project.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b.cost - a.cost)

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Projects</CardTitle>
        <Input placeholder="Search projects…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Input tokens</TableHead>
              <TableHead>Output tokens</TableHead>
              <TableHead>Events</TableHead>
              <TableHead>Estimated cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.project}>
                <TableCell>
                  <Link href={`/projects/${encodeURIComponent(p.project)}`} className="hover:underline">
                    {p.project}
                  </Link>
                </TableCell>
                <TableCell>{p.inputTokens.toLocaleString()}</TableCell>
                <TableCell>{p.outputTokens.toLocaleString()}</TableCell>
                <TableCell>{p.events.toLocaleString()}</TableCell>
                <TableCell>${p.cost.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
```

- [ ] **Step 2: Write `app/projects/[id]/page.tsx`**

```tsx
'use client'

import Link from 'next/link'
import { use } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface SessionSummary {
  sessionId: string
  cost: number
  inputTokens: number
  outputTokens: number
  events: number
  lastTimestamp: string
  models: string[]
}

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data } = useLiveSWR<{ items: SessionSummary[]; total: number }>(`/api/projects/${encodeURIComponent(id)}`)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{decodeURIComponent(id)}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Session</TableHead>
              <TableHead>Models</TableHead>
              <TableHead>Input tokens</TableHead>
              <TableHead>Output tokens</TableHead>
              <TableHead>Last active</TableHead>
              <TableHead>Estimated cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.items ?? []).map((s) => (
              <TableRow key={s.sessionId}>
                <TableCell>
                  <Link href={`/sessions/${s.sessionId}`} className="hover:underline">
                    {s.sessionId.slice(0, 8)}
                  </Link>
                </TableCell>
                <TableCell>{s.models.join(', ')}</TableCell>
                <TableCell>{s.inputTokens.toLocaleString()}</TableCell>
                <TableCell>{s.outputTokens.toLocaleString()}</TableCell>
                <TableCell>{new Date(s.lastTimestamp).toLocaleString()}</TableCell>
                <TableCell>${s.cost.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
```

- [ ] **Step 3: Verify manually**

Run: `npm run dev`, open `http://localhost:3000/projects`, click into a project.
Expected: list of real projects with search working; detail page shows that project's sessions linking to `/sessions/<id>`.

- [ ] **Step 4: Commit**

```bash
git add app/projects
git commit -m "Add projects list and project detail pages"
```

---

### Task 15: Sessions pages (search/filter/sort/paginate + drill-down)

**Files:**
- Create: `app/sessions/page.tsx`
- Create: `app/sessions/[id]/page.tsx`

**Interfaces:**
- Consumes: `/api/sessions` (query params `search`, `project`, `model`, `sortBy`, `sortDir`, `page`, `pageSize`), `/api/sessions/[id]`

- [ ] **Step 1: Write `app/sessions/page.tsx`**

```tsx
'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface SessionSummary {
  sessionId: string
  project: string
  cost: number
  inputTokens: number
  outputTokens: number
  events: number
  lastTimestamp: string
  models: string[]
}

type SortBy = 'lastTimestamp' | 'cost' | 'events'

export default function SessionsPage() {
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortBy>('lastTimestamp')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const pageSize = 25

  const query = useMemo(() => {
    const params = new URLSearchParams({ sortBy, sortDir, page: String(page), pageSize: String(pageSize) })
    if (search) params.set('search', search)
    return params.toString()
  }, [search, sortBy, sortDir, page])

  const { data } = useLiveSWR<{ items: SessionSummary[]; total: number }>(`/api/sessions?${query}`)
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1

  function toggleSort(column: SortBy) {
    if (sortBy === column) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(column)
      setSortDir('desc')
    }
    setPage(1)
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Sessions</CardTitle>
        <Input
          placeholder="Search by session, project, or path…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          className="max-w-xs"
        />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Session</TableHead>
              <TableHead>Project</TableHead>
              <TableHead>Models</TableHead>
              <TableHead className="cursor-pointer" onClick={() => toggleSort('events')}>
                Messages {sortBy === 'events' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </TableHead>
              <TableHead className="cursor-pointer" onClick={() => toggleSort('lastTimestamp')}>
                Last active {sortBy === 'lastTimestamp' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </TableHead>
              <TableHead className="cursor-pointer" onClick={() => toggleSort('cost')}>
                Estimated cost {sortBy === 'cost' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.items ?? []).map((s) => (
              <TableRow key={s.sessionId}>
                <TableCell>
                  <Link href={`/sessions/${s.sessionId}`} className="hover:underline">
                    {s.sessionId.slice(0, 8)}
                  </Link>
                </TableCell>
                <TableCell>
                  <Link href={`/projects/${encodeURIComponent(s.project)}`} className="hover:underline">
                    {s.project}
                  </Link>
                </TableCell>
                <TableCell>{s.models.join(', ')}</TableCell>
                <TableCell>{s.events.toLocaleString()}</TableCell>
                <TableCell>{new Date(s.lastTimestamp).toLocaleString()}</TableCell>
                <TableCell>${s.cost.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages} ({data?.total ?? 0} sessions)
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
```

- [ ] **Step 2: Write `app/sessions/[id]/page.tsx`**

```tsx
'use client'

import { use } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface AssistantEvent {
  timestamp: string
  model: string
  tokens: { inputTokens: number; outputTokens: number; cacheCreationInputTokens: number; cacheReadInputTokens: number }
}

interface SessionDetail {
  sessionId: string
  project: string
  events: AssistantEvent[]
  meta: { cwd: string | null; gitBranch: string | null; firstTimestamp: string; lastTimestamp: string }
}

export default function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data } = useLiveSWR<SessionDetail>(`/api/sessions/${id}`)

  if (!data) return <p className="text-muted-foreground">Loading…</p>

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{data.sessionId}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-sm text-muted-foreground">
          <Badge variant="outline">{data.project}</Badge>
          {data.meta.gitBranch && <Badge variant="outline">branch: {data.meta.gitBranch}</Badge>}
          <span>{data.meta.cwd}</span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Message timeline</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col divide-y">
          {data.events.map((event, index) => (
            <div key={index} className="flex items-center justify-between py-2 text-sm">
              <span className="text-muted-foreground">{new Date(event.timestamp).toLocaleString()}</span>
              <Badge variant="outline">{event.model}</Badge>
              <span>in: {event.tokens.inputTokens.toLocaleString()}</span>
              <span>out: {event.tokens.outputTokens.toLocaleString()}</span>
              <span>cache read: {event.tokens.cacheReadInputTokens.toLocaleString()}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
```

- [ ] **Step 3: Verify manually**

Run: `npm run dev`, open `http://localhost:3000/sessions`.
Expected: search filters rows, clicking a column header toggles sort (arrow indicator flips), pagination buttons move between pages, clicking a session opens its message timeline.

- [ ] **Step 4: Commit**

```bash
git add app/sessions
git commit -m "Add sessions list with search/sort/pagination and session drill-down"
```

---

### Task 16: Models page

**Files:**
- Create: `app/models/page.tsx`

**Interfaces:**
- Consumes: `/api/models` via `useLiveSWR`

- [ ] **Step 1: Write `app/models/page.tsx`**

```tsx
'use client'

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { useLiveSWR } from '@/lib/hooks/use-live-swr'

interface ModelBreakdown {
  model: string
  inputTokens: number
  outputTokens: number
  cost: number
  events: number
}

export default function ModelsPage() {
  const { data } = useLiveSWR<ModelBreakdown[]>('/api/models')
  const rows = [...(data ?? [])].sort((a, b) => b.cost - a.cost)

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Estimated cost by model</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="model" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip />
              <Bar dataKey="cost" fill="#8884d8" name="Estimated cost ($)" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Models</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Model</TableHead>
                <TableHead>Input tokens</TableHead>
                <TableHead>Output tokens</TableHead>
                <TableHead>Messages</TableHead>
                <TableHead>Estimated cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => (
                <TableRow key={m.model}>
                  <TableCell>{m.model}</TableCell>
                  <TableCell>{m.inputTokens.toLocaleString()}</TableCell>
                  <TableCell>{m.outputTokens.toLocaleString()}</TableCell>
                  <TableCell>{m.events.toLocaleString()}</TableCell>
                  <TableCell>${m.cost.toFixed(2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
```

- [ ] **Step 2: Verify manually**

Run: `npm run dev`, open `http://localhost:3000/models`.
Expected: bar chart and table both show real per-model cost/token data from `~/.claude`.

- [ ] **Step 3: Commit**

```bash
git add app/models
git commit -m "Add per-model breakdown page"
```

---

### Task 17: Empty states, error banners, and responsive pass

**Files:**
- Create: `components/empty-state.tsx`
- Create: `components/unreadable-banner.tsx`
- Modify: `app/api/stats/summary/route.ts` (include `skippedFileCount`)
- Modify: `app/page.tsx` (render `UnreadableBanner` and handle the zero-data case)

**Interfaces:**
- Produces: `<EmptyState title, description>` for "no data" states; `<UnreadableBanner count>` showing "`N` files couldn't be read" when `count > 0`, rendering nothing when `count === 0`.

- [ ] **Step 1: Write `components/empty-state.tsx`**

```tsx
export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-16 text-center">
      <h3 className="text-lg font-medium">{title}</h3>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
    </div>
  )
}
```

- [ ] **Step 2: Write `components/unreadable-banner.tsx`**

```tsx
export function UnreadableBanner({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <div className="rounded-md border border-yellow-600/40 bg-yellow-600/10 px-4 py-2 text-sm text-yellow-500">
      {count} file{count === 1 ? '' : 's'} in ~/.claude couldn't be read and were skipped.
    </div>
  )
}
```

- [ ] **Step 3: Modify `app/api/stats/summary/route.ts` to include `skippedFileCount`**

```ts
import { NextResponse } from 'next/server'
import { getRepository } from '@/lib/data/repository'
import { getSummary } from '@/lib/data/queries'

export async function GET() {
  const repo = getRepository()
  await repo.ensureInitialized()
  return NextResponse.json({ ...getSummary(repo.getAggregate()), skippedFileCount: repo.getSkippedFileCount() })
}
```

- [ ] **Step 4: Modify `app/page.tsx` to show the banner and an empty state when there is no data**

```tsx
import { SummaryCards } from '@/components/summary-cards'
import { UsageTrendChart } from '@/components/usage-trend-chart'
import { ModelShareChart } from '@/components/model-share-chart'
import { TopProjectsTable } from '@/components/top-projects-table'
import { UnreadableBanner } from '@/components/unreadable-banner'
import { EmptyState } from '@/components/empty-state'
import { getRepository } from '@/lib/data/repository'
import { getSummary } from '@/lib/data/queries'

export default async function OverviewPage() {
  const repo = getRepository()
  await repo.ensureInitialized()
  const summary = getSummary(repo.getAggregate())

  if (summary.sessionCount === 0) {
    return (
      <EmptyState
        title="No Claude usage data found"
        description="No session files were found under ~/.claude/projects on this device yet. Use Claude Code and this dashboard will populate automatically."
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <UnreadableBanner count={repo.getSkippedFileCount()} />
      <SummaryCards />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <UsageTrendChart />
        <ModelShareChart />
      </div>
      <TopProjectsTable />
    </div>
  )
}
```

- [ ] **Step 5: Verify manually across breakpoints**

Run: `npm run dev`. In the browser devtools, resize the viewport to mobile (375px), tablet (768px), and desktop (1440px) widths on `/`, `/projects`, `/sessions`, `/models`.
Expected: summary cards reflow from 2 → 3 → 6 columns; tables remain usable (horizontal scroll on narrow widths is acceptable); nav bar does not overflow; no layout breaks at any width.

- [ ] **Step 6: Run the full test suite**

Run: `npx vitest run`
Expected: all tests across every task pass.

- [ ] **Step 7: Commit**

```bash
git add components/empty-state.tsx components/unreadable-banner.tsx app/api/stats/summary/route.ts app/page.tsx
git commit -m "Add empty states, unreadable-file banner, and responsive verification"
```

---

### Task 18: Context window utilization

The spec's functional requirements explicitly list "context window utilization" as a metric. It isn't logged directly anywhere in `~/.claude`, but it can be approximated per session as the highest single-turn `inputTokens + cacheReadInputTokens + cacheCreationInputTokens` (the total context loaded into that turn) divided by that model's context window limit.

**Files:**
- Create: `lib/data/contextWindow.ts`
- Test: `lib/data/contextWindow.test.ts`
- Modify: `lib/data/aggregator.ts` (add `peakContextTokens` to `SessionSummary`, computed during the existing per-file loop)
- Modify: `lib/data/aggregator.test.ts` (assert `peakContextTokens` on the existing multi-file test)
- Modify: `lib/data/queries.ts` (add `contextWindowLimit` and `contextUtilization` to each item returned by `getSessions`)
- Modify: `lib/data/queries.test.ts` (assert the new fields)
- Modify: `app/sessions/page.tsx` (add a "Context used" column)
- Modify: `app/sessions/[id]/page.tsx` (show a context-utilization badge)

**Interfaces:**
- Consumes: `AssistantEvent` from `./types`
- Produces: `CONTEXT_WINDOW_LIMITS: Record<string, number>`, `getContextWindowLimit(model: string): number`

- [ ] **Step 1: Write the failing test**

`lib/data/contextWindow.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { getContextWindowLimit } from './contextWindow'

describe('getContextWindowLimit', () => {
  it('returns the known limit for a recognized model', () => {
    expect(getContextWindowLimit('claude-sonnet-5')).toBe(200_000)
  })

  it('falls back to a default limit for an unrecognized model', () => {
    expect(getContextWindowLimit('some-future-model-xyz')).toBe(200_000)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/data/contextWindow.test.ts`
Expected: FAIL — `./contextWindow` module not found.

- [ ] **Step 3: Write `lib/data/contextWindow.ts`**

```ts
export const CONTEXT_WINDOW_LIMITS: Record<string, number> = {
  'claude-opus-4-8': 200_000,
  'claude-sonnet-5': 200_000,
  'claude-haiku-4-5-20251001': 200_000,
}

const DEFAULT_CONTEXT_WINDOW_LIMIT = 200_000

export function getContextWindowLimit(model: string): number {
  return CONTEXT_WINDOW_LIMITS[model] ?? DEFAULT_CONTEXT_WINDOW_LIMIT
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/data/contextWindow.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Add a failing assertion to the existing aggregator test**

In `lib/data/aggregator.test.ts`, add to the first `it` block (after the existing `expect(agg.bySession['sess-2'].models)` line):

```ts
    expect(agg.bySession['sess-1'].peakContextTokens).toBe(100)
    expect(agg.bySession['sess-2'].peakContextTokens).toBe(200)
```

Run: `npx vitest run lib/data/aggregator.test.ts`
Expected: FAIL — `peakContextTokens` is `undefined`.

- [ ] **Step 6: Modify `lib/data/aggregator.ts`**

Add `peakContextTokens: number` to the `SessionSummary` interface:

```ts
export interface SessionSummary extends Totals {
  sessionId: string
  project: string
  cwd: string | null
  firstTimestamp: string
  lastTimestamp: string
  filePath: string
  models: string[]
  peakContextTokens: number
}
```

In `buildAggregate`, track the peak alongside `sessionTotals` and `modelsInSession`:

```ts
    const modelsInSession = new Set<string>()
    let sessionTotals = emptyTotals()
    let peakContextTokens = 0

    for (const event of file.events) {
      const delta = eventTotals(event)
      Object.assign(totals, addTotals(totals, delta))
      const day = event.timestamp.slice(0, 10)
      if (day) addInto(byDay, day, delta)
      addInto(byProject, file.project, delta)
      addInto(byModel, event.model, delta)
      modelsInSession.add(event.model)
      sessionTotals = addTotals(sessionTotals, delta)
      const contextTokens = event.tokens.inputTokens + event.tokens.cacheReadInputTokens + event.tokens.cacheCreationInputTokens
      if (contextTokens > peakContextTokens) peakContextTokens = contextTokens
    }

    bySession[file.sessionId] = {
      ...sessionTotals,
      sessionId: file.sessionId,
      project: file.project,
      cwd: file.meta.cwd,
      firstTimestamp: file.meta.firstTimestamp,
      lastTimestamp: file.meta.lastTimestamp,
      filePath: file.meta.filePath,
      models: Array.from(modelsInSession),
      peakContextTokens,
    }
```

- [ ] **Step 7: Run test to verify it passes**

Run: `npx vitest run lib/data/aggregator.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 8: Add a failing assertion to the existing queries test**

In `lib/data/queries.test.ts`, extend the `getSessions filters by project and paginates` test:

```ts
    expect(result.items[0].contextUtilization).toBeCloseTo(100 / 200_000, 10)
    expect(result.items[0].contextWindowLimit).toBe(200_000)
```

Run: `npx vitest run lib/data/queries.test.ts`
Expected: FAIL — `contextUtilization` is `undefined`.

- [ ] **Step 9: Modify `lib/data/queries.ts`**

Add the import and compute the fields when building session results:

```ts
import { getContextWindowLimit } from './contextWindow'
```

Change the `getSessions` return mapping so each item includes the new fields — replace `let items = Object.values(agg.bySession)` with:

```ts
  let items = Object.values(agg.bySession).map((s) => {
    const limit = getContextWindowLimit(s.models[0] ?? '')
    return { ...s, contextWindowLimit: limit, contextUtilization: limit > 0 ? s.peakContextTokens / limit : 0 }
  })
```

Update the `SessionSummary` usages in this file's return type to `Array<SessionSummary & { contextWindowLimit: number; contextUtilization: number }>` (adjust the `getSessions` function signature's return type accordingly).

- [ ] **Step 10: Run test to verify it passes**

Run: `npx vitest run lib/data/queries.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 11: Add a "Context used" column to the sessions table**

In `app/sessions/page.tsx`, extend the `SessionSummary` interface with `contextUtilization: number`, add a `<TableHead>Context used</TableHead>` after the "Estimated cost" header, and a corresponding cell in the row map:

```tsx
                <TableCell>{(s.contextUtilization * 100).toFixed(0)}%</TableCell>
```

- [ ] **Step 12: Add a context-utilization badge to the session detail page**

In `app/sessions/[id]/page.tsx`, extend `SessionDetail` with `contextUtilization?: number` is not available on the raw parsed file returned by `/api/sessions/[id]` (that route returns the `ParsedFile`, not a `SessionSummary`) — instead compute it inline from the loaded events:

```tsx
  const peakContext = Math.max(0, ...data.events.map((e) => e.tokens.inputTokens + e.tokens.cacheReadInputTokens + e.tokens.cacheCreationInputTokens))
```

Add this line after the `if (!data) return ...` guard, and render a badge in the header `CardContent`:

```tsx
          <Badge variant="outline">peak context: {peakContext.toLocaleString()} tokens</Badge>
```

- [ ] **Step 13: Verify manually**

Run: `npm run dev`, open `/sessions`.
Expected: "Context used" column shows a percentage per session; opening a session shows a "peak context" badge.

- [ ] **Step 14: Run the full test suite**

Run: `npx vitest run`
Expected: all tests pass.

- [ ] **Step 15: Commit**

```bash
git add lib/data/contextWindow.ts lib/data/contextWindow.test.ts lib/data/aggregator.ts lib/data/aggregator.test.ts lib/data/queries.ts lib/data/queries.test.ts app/sessions/page.tsx "app/sessions/[id]/page.tsx"
git commit -m "Add context window utilization metric to sessions"
```

---

## Post-plan manual verification (not a task — run once implementation is complete)

1. `npm run dev`, open `http://localhost:3000` and confirm totals roughly match what's expected from your real `~/.claude` (spot-check one project's session count against `ls ~/.claude/projects/<project>/*.jsonl | wc -l`).
2. Start a brand-new Claude Code session in another terminal, send a couple of messages, and confirm the dashboard's Overview page updates without a manual refresh within a few seconds.
3. Temporarily rename `~/.claude` (or point `CLAUDE_DASHBOARD_HOME` at a nonexistent path) and confirm the empty state renders instead of a crash.
