# Linear Workflow — NASDOOM Dashboard

## Team

**NASDOOM** — key: `NAS`, team_id: `aaddbe1a-a8a2-48fe-bebf-4adb34d67618`

All tickets are on this team. Always pass a `projectId` when creating a ticket — never
create at team level only.

## Projects

| Project           | ID                                     | Color  | Purpose                                                  |
| ----------------- | -------------------------------------- | ------ | -------------------------------------------------------- |
| Foundation        | `6748d3ad-c719-45d7-94a9-fd5dba42d3d6` | Orange | Repo init, design tokens, proxy, PWA config              |
| API & Stores      | `749709b2-de22-49fa-b70c-7852a47fd39a` | Blue   | All 6 API clients + downloads and system stores          |
| Components        | `1b7c0c20-359a-4455-be70-7e220f1bbbaf` | Pink   | All reusable Svelte components                           |
| Pages & QA        | `ad48dfb8-5d20-4cd9-902b-105e973b0d70` | Amber  | Page implementations + test passes                       |
| NASDOOM Dashboard | `db48a3f5-73e7-4289-bbcc-0732028f5041` | Orange | Umbrella — cross-cutting or unclassified work            |

## Ticket Routing

| Ticket is about                              | Project       |
| -------------------------------------------- | ------------- |
| Repo setup, Tailwind, fonts, proxy, manifest | Foundation    |
| sonarr.ts, radarr.ts, sabnzbd.ts, etc.       | API & Stores  |
| downloads.ts, system.ts stores               | API & Stores  |
| Any .svelte file in `src/lib/components/`    | Components    |
| Any +page.svelte, page test pass             | Pages & QA    |
| Docs, cross-project, architecture            | NASDOOM Dashboard |

## Current Ticket State (as of 2026-05-04)

All 45 tickets are in **Backlog**. None are In Progress, In Review, or Done.

Ticket ranges:
- NAS-1 to NAS-4 — Foundation (4 tickets)
- NAS-5 to NAS-12 — API & Stores (8 tickets)
- NAS-13 to NAS-33 — Components (21 tickets)
- NAS-34 to NAS-45 — Pages & QA (12 tickets: 6 pages + 6 test passes)

## Workflow Rules

1. **Read before creating.** Query the NASDOOM team and check the ticket exists before
   filing a new one. Duplicate tickets are waste.

2. **Move tickets as you work.** Set to In Progress when you start. In Review when a
   change is ready for verification. Done when verified and complete.

3. **Ticket descriptions are the spec.** If the description says what to build and how to
   verify it, that is the source of truth. Do not deviate from it without reporting back.

4. **Follow-up tickets.** If you discover out-of-scope work during a task, file a new ticket
   before closing the current one. Don't expand scope silently.

5. **No ticket, no work.** If a task isn't tracked in Linear, don't start it. File the ticket
   first, then work from it.

## Build Sequence

Work tickets in this order — later phases depend on earlier ones being complete:

```
Foundation (NAS-1 → NAS-4)
    ↓
API & Stores (NAS-5 → NAS-12)
    ↓
Components (NAS-13 → NAS-33)
    ↓
Pages & QA (NAS-34 → NAS-45)
```

Within each phase, tickets may be worked in any order unless one explicitly depends on another.

---

## Triage Configuration

Requires Linear Business plan. Framework reference: `miru-context/linear-triage-framework.md`
in the Miru repo.

### Setup checklist

- [ ] Triage enabled for NASDOOM team
- [ ] Triage Responsibility set to Dreighto
- [ ] Default new issue status set to Triage
- [ ] Rule 1 (Bug fast-track) created
- [ ] Rule 2 (UI / Component surface) created
- [ ] Rule 3 (Backend / Service integration surface) created
- [ ] Rule 4 (Chores) created
- [ ] Rule 5 (Catch-all) created
- [ ] Triage Intelligence guidance pasted in
- [ ] `needs-review` label created in workspace (grey `#6B7280`)

### Linear UI steps

```
1. NASDOOM team → Settings → Triage → Enable
2. Triage Responsibility → Dreighto
3. Team Settings → Workflow → Default status for new issues → Triage
4. Triage → Rules → add each rule below in order
5. Triage → Triage Intelligence → Additional Guidance → paste text below
6. Workspace Settings → Labels → New label → needs-review / #6B7280
```

### Rules (configure top to bottom — order matters)

**Rule 1 — Bug fast-track**

| Field | Value |
|---|---|
| Condition | Label = `Bug` OR title contains: `broken` / `error` / `crash` / `fix` / `not working` |
| Priority | High |
| Label | `claude-code` |
| Status | Todo |

**Rule 2 — UI / Component surface**

| Field | Value |
|---|---|
| Condition | Label = `design` OR title contains: `Component —` / `svelte` / `UI` / `layout` / `modal` / `card` / `sheet` / `page` |
| Priority | Medium |
| Label | `cursor` |
| Status | Backlog |

**Rule 3 — Backend / Service integration**

| Field | Value |
|---|---|
| Condition | Title contains: `Sonarr` / `Radarr` / `SABnzbd` / `Plex` / `Tautulli` / `NZBGet` / `API` / `proxy` / `endpoint` / `route` / `store` / `server` |
| Priority | Medium |
| Label | `claude-code` |
| Status | Backlog |

**Rule 4 — Chores**

| Field | Value |
|---|---|
| Condition | Label = `chore` OR title contains: `cleanup` / `refactor` / `rename` / `type` / `lint` |
| Priority | Low |
| Label | `claude-code` |
| Status | Backlog |

**Rule 5 — Catch-all (no condition)**

| Field | Value |
|---|---|
| Condition | (none — matches everything not caught above) |
| Priority | Medium |
| Label | `needs-review` |
| Assign | Dreighto |
| Status | Backlog |

### Triage Intelligence guidance

Paste this exactly into Team Settings → Triage → Triage Intelligence → Additional Guidance:

```
UI, Svelte components, and layout work should go to cursor.
API routes, server-side logic, and service integrations (Sonarr, Radarr,
SABnzbd, Plex, Tautulli, NZBGet) should go to claude-code.
Bug reports and broken functionality should go to claude-code at High priority.
Chores and refactors should go to claude-code at Low priority.
Flag duplicates aggressively — this project has many similar component tickets
across Components and Pages phases.
```
