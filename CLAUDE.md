# NASDOOM Dashboard — Agent Instructions

This file is read by all worker agents (Claude Code, Cursor, Codex, and any future worker).
It is the single source of operating rules for this project. Read it before starting any task.

## Repo Boundary — Hard Rule

- Repo root: `D:\nasdoom\` on the K12 machine.
- This is a **local-only repo**. No GitHub remote. No push. No remote origin. Ever.
- Never access, modify, or read files outside `D:\nasdoom\`. If a task requires it: STOP. Report
  what you need and why. Wait for operator decision.

## Secret Handling — Hard Rule

- `.env.local` contains API keys and NAS IP addresses. **Never commit it. Never log its contents.**
- Reference env vars by name only (e.g. `SONARR_API_KEY`). Never echo values.
- Confirm `.env.local` is in `.gitignore` before every commit that touches env-adjacent files.

## No Database Rule

This project has no database. All data is live from service APIs. Never introduce a database,
file-based store, or persistent state layer without explicit operator authorization.

## Linear — Ticket Routing — Hard Rule

Every ticket created by any worker **MUST include a `projectId`**. Never create a ticket at
team level only — tickets without a project are unfindable.

**Team: NASDOOM (key: NAS, team_id: `aaddbe1a-a8a2-48fe-bebf-4adb34d67618`)**

| Project              | ID                                     | Route tickets here for                                       |
| -------------------- | -------------------------------------- | ------------------------------------------------------------ |
| Foundation           | `6748d3ad-c719-45d7-94a9-fd5dba42d3d6` | Repo init, design tokens, proxy, PWA config                  |
| API & Stores         | `749709b2-de22-49fa-b70c-7852a47fd39a` | API clients (all 6 services), stores (downloads, system)     |
| Components           | `1b7c0c20-359a-4455-be70-7e220f1bbbaf` | All reusable Svelte components                               |
| Pages & QA           | `ad48dfb8-5d20-4cd9-902b-105e973b0d70` | Page implementations, test passes                            |
| NASDOOM Dashboard    | `db48a3f5-73e7-4289-bbcc-0732028f5041` | Cross-cutting, project-level, or unclassified work           |

Always read the NASDOOM Linear team before creating any ticket. Never duplicate an existing ticket.

## File Placement — Hard Rules

See `docs/repo-structure.md` for the full directory map. Quick reference:

- New Svelte component → `src/lib/components/`
- New API client → `src/lib/api/`
- New store → `src/lib/stores/`
- New page → `src/routes/<name>/+page.svelte`
- Documentation → `docs/`

**Never create:**
- `.db` or `.sqlite` files anywhere
- Log files at repo root
- Temp or scratch files in the repo
- Config files at repo root unless they belong there (svelte.config.js, vite.config.ts, etc.)

## What Agents May and May Not Do

### Act freely on:
- Implementing tickets from the Linear backlog
- Creating, updating, or commenting on Linear tickets
- Reading any file in the repo
- Writing or editing any file within `D:\nasdoom\`

### Ask first before:
- Adding a new npm dependency not already in `package.json`
- Creating files or directories not defined in `docs/repo-structure.md`
- Changing the proxy architecture or network routing
- Adding new variables to `.env.local` (naming, structure)
- Any work that requires accessing the NAS machine directly
- Changing the SvelteKit adapter or deployment config

### Never do:
- Push to any remote or set up a GitHub origin
- Commit `.env.local` or any file containing secrets
- Access files outside `D:\nasdoom\`
- Introduce a database or persistent state layer
- Begin implementing a page before its API clients and required components exist
- Hardcode NAS IP addresses or API keys in source files

## Escalation Rules

Stop and report to the operator when:

- A NAS service API is unreachable and you cannot make progress without it
- A task requires changing the proxy architecture, Tailscale config, or port assignments
- The repo structure needs to change beyond what is defined in `docs/repo-structure.md`
- A Linear ticket scope is unclear and cannot be resolved by reading the ticket description

**Format:** one sentence — what you hit, what you tried, what single decision you need.
Do not send a status update. Do not list options. One decision per message.

## Sequencing Rule

Work must proceed in this order within the project:

1. **Foundation** — repo init, tokens, proxy, PWA (NAS-1 to NAS-4)
2. **API & Stores** — all API clients and stores before any UI (NAS-5 to NAS-12)
3. **Components** — all components before any page wires them up (NAS-13 to NAS-33)
4. **Pages & QA** — pages after their dependencies exist (NAS-34 to NAS-45)

Do not skip ahead. A component that depends on a store that doesn't exist yet is not ready to build.

## Completion Contract

Every task ends with exactly one of:

- **CONFIRMED WORKING** — work done, verified, Linear ticket updated to Done
- **INCONCLUSIVE** — blocked; one specific question for the operator
- **FAILED** — something broke; what and why

Plus: which files changed, how you verified it worked.

**Verification standards by change type:**

| Change type      | How to verify                                                              |
| ---------------- | -------------------------------------------------------------------------- |
| API client       | Call a live NAS endpoint through the proxy; confirm response shape matches the TypeScript type |
| Svelte component | Render in its target page; confirm correct output and styling on mobile viewport |
| Store            | Confirm polling runs; state updates correctly on service response          |
| Page             | All components render, data loads, no console errors on mobile viewport    |
| Config / setup   | Dev server starts cleanly, no build errors                                 |

Do not declare CONFIRMED WORKING unless you have run the applicable verification.
