# Claude Usage Dashboard — Design

Date: 2026-07-04

## Purpose

A local, device-level dashboard that scans the user's `~/.claude` directory and
displays usage statistics across every Claude Code project and session on the
machine — tokens, cost estimates, sessions, models, and trends — in a modern,
responsive, dark-mode-first UI that updates live as new usage data is written.

## Grounding: real `~/.claude` data shape

Inspected on the target machine before design:

- `~/.claude/projects/<sanitized-cwd>/<sessionId>.jsonl` — one file per session.
  18 project directories, 98 session files, ~82MB total today; grows over time.
- Each `.jsonl` line is a JSON event. Relevant `type`s: `assistant`, `user`,
  `system`, `mode`, `permission-mode`, `last-prompt`, `file-history-snapshot`,
  `attachment`, `image`, `create`, `direct`, `queue-operation`, `update`,
  `ai-title`, `text`, `thinking`, `message`.
- `assistant` events carry a `message.usage` block:
  `input_tokens`, `output_tokens`, `cache_creation_input_tokens`,
  `cache_read_input_tokens`, `cache_creation.ephemeral_5m_input_tokens`,
  `cache_creation.ephemeral_1h_input_tokens`, `service_tier`, `model`
  (e.g. `claude-opus-4-8`), plus `sessionId`, `cwd`, `timestamp` (ISO),
  `gitBranch`, `version` at the event top level.
- `~/.claude/history.jsonl` — flat prompt history: `display`, `project`,
  `sessionId`, `timestamp` (epoch ms).
- No file anywhere logs actual billed cost — only token counts. Cost must be
  an **estimate** computed from a pricing table, clearly labeled as such,
  since actual billing depends on the user's plan (flat-rate subscription vs
  pay-as-you-go API).

## Decisions

1. **Runtime**: single Next.js app (App Router), run locally via `npm run dev`
   / `next start`, bound to loopback only. Not deployed to any cloud platform
   — `~/.claude` is device-specific, so the app only makes sense running on
   the same machine whose data it reads.
2. **Live updates**: chokidar watches `~/.claude/projects/**/*.jsonl` and
   `history.jsonl`; changes push through an SSE endpoint (`/api/stream`) that
   the frontend subscribes to, triggering SWR cache revalidation. No manual
   refresh needed.
3. **Cost**: estimated from a built-in public per-model pricing table
   (input / output / cache-write / cache-read $ per token), always labeled
   "estimated cost" in the UI. No plan-type toggle — out of scope for v1.
4. **Caching/performance**: on-disk aggregate snapshot keyed by each source
   file's `{mtimeMs, size}`. On startup, only files that changed since the
   snapshot are re-parsed; the rest of the aggregate loads instantly from
   disk. On a file-change event, that file's prior contribution is subtracted
   from the in-memory aggregate and it is fully re-parsed and re-added — no
   byte-offset tailing, since individual files are small (currently under
   ~550KB) and full re-parse is cheap and avoids offset-invalidation bugs.

## Architecture

```
app/
  page.tsx                     Overview dashboard
  projects/page.tsx            Projects list
  projects/[id]/page.tsx       Project detail
  sessions/page.tsx            Sessions list (search/filter/sort/paginate)
  sessions/[id]/page.tsx       Session drill-down (message timeline)
  models/page.tsx              Per-model breakdown
  api/
    stats/summary/route.ts
    stats/timeseries/route.ts
    projects/route.ts
    projects/[id]/route.ts
    models/route.ts
    sessions/route.ts
    sessions/[id]/route.ts
    stream/route.ts            SSE push on data change
lib/
  data/
    scanner.ts                 Walk ~/.claude, list files + mtime/size
    parser.ts                  Stream-parse one .jsonl file into events
    aggregator.ts               Merge events into rollups (totals, by day/
                                 week/month, by project, by model, by session)
    cache.ts                   On-disk snapshot, incremental re-parse
    watcher.ts                 chokidar → incremental aggregate updates + SSE
    pricing.ts                 Per-model $/token table + cost estimation
  claudeHome.ts                Resolves ~/.claude, overridable via
                                CLAUDE_DASHBOARD_HOME env var for tests
components/                    shadcn/ui-based dashboard components
```

Data layer (`lib/data/*`) is plain Node/TypeScript with no Next.js
dependency, so it can be unit tested directly.

## UI

- Tailwind CSS + shadcn/ui; dark mode default via `next-themes`, light mode
  toggle available.
- Charts via Recharts: trend lines/areas, bar comparisons, pie/donut shares.
- Client data fetching via SWR; SSE stream triggers revalidation for live
  updates.
- Fully responsive: desktop/laptop/tablet/mobile via Tailwind breakpoints;
  tables collapse to stacked cards or scroll horizontally on small screens.
- Large lists (sessions) are paginated and virtualized
  (`@tanstack/react-virtual`) rather than rendered in full.

### Pages

1. **Overview (`/`)** — summary cards (total tokens in/out, sessions,
   estimated cost, projects, cache hit rate), daily usage trend chart, token
   share by model, top projects table.
2. **Projects (`/projects` → `/projects/[id]`)** — sortable/filterable list of
   projects with usage totals; detail view shows sessions, usage trend, and
   models used within that project.
3. **Sessions (`/sessions` → `/sessions/[id]`)** — global session list with
   search/filter (project, model, date range) and sortable columns (date,
   tokens, cost, message count, duration); detail view is a per-message
   timeline with token usage and cache stats per turn.
4. **Models (`/models`)** — per-model breakdown over time and cost.

## Error handling

- No `~/.claude` directory found → friendly empty state, not a crash.
- A line that fails `JSON.parse` is skipped and logged; the rest of the file
  still parses.
- An unreadable file/directory (permissions) is skipped; a small
  non-blocking banner reports how many items couldn't be read.
- API routes return structured error JSON; the frontend shows an inline
  error state per widget rather than failing the whole page.

## Testing

- Vitest unit tests for `parser.ts`, `aggregator.ts`, `pricing.ts` using
  fixture `.jsonl` snippets modeled on the real event shapes above.
- API route integration tests against a temporary mock `.claude` directory,
  using the `CLAUDE_DASHBOARD_HOME` override so tests never touch real data.
- Manual verification against the real `~/.claude` on this machine to
  sanity-check totals, plus a live-update check (generate new Claude Code
  activity elsewhere and confirm the dashboard updates without a refresh).

## Out of scope (v1)

- Plan-type toggle / actual billed cost (flat-rate vs pay-as-you-go).
- Multi-device aggregation (this reads one device's `~/.claude` only).
- Authentication — this is a local-only tool with no external network
  exposure.
