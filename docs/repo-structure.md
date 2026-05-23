# Repo Structure — NASDOOM Dashboard

## Root Layout

```
D:\nasdoom\
├── src/
│   ├── routes/                    ← SvelteKit pages and API routes
│   └── lib/                       ← Shared library code
├── docs/                          ← Project documentation (this directory)
├── static/                        ← Static assets (fonts, icons, manifest.json)
├── CLAUDE.md                      ← Agent operating instructions
├── .env.local                     ← API keys + NAS IPs — NEVER COMMIT
├── svelte.config.js
├── vite.config.ts
├── tsconfig.json
└── package.json
```

## Routes

```
src/routes/
├── +layout.svelte                 ← Root layout: NavBar + BottomNav wrappers
├── +page.svelte                   ← Home — overview dashboard
├── api/
│   └── [service]/
│       └── [...path]/
│           └── +server.ts         ← Server-side proxy to NAS services
├── search/
│   └── +page.svelte               ← Search & Add media (Sonarr + Radarr lookup)
├── library/
│   └── +page.svelte               ← Library Management (browse + manage)
├── downloads/
│   └── +page.svelte               ← Downloads — real-time queue + history
├── system/
│   └── +page.svelte               ← System Controls — service health + disk
└── analytics/
    └── +page.svelte               ← Analytics — Tautulli library stats
```

## Library Code

```
src/lib/
├── api/
│   ├── sonarr.ts                  ← Sonarr client (port 7882)
│   ├── radarr.ts                  ← Radarr client (port 7881)
│   ├── sabnzbd.ts                 ← SABnzbd client (port 8171)
│   ├── nzbget.ts                  ← NZBGet client (port TBD, JSON-RPC)
│   ├── plex.ts                    ← Plex client (port 32400)
│   └── tautulli.ts                ← Tautulli client (port 8181)
├── components/
│   ├── NavBar.svelte
│   ├── BottomNav.svelte
│   ├── PageHeader.svelte
│   ├── StatTile.svelte
│   ├── StatusBadge.svelte
│   ├── ServicePill.svelte
│   ├── SectionLabel.svelte
│   ├── DownloadCard.svelte
│   ├── MediaCard.svelte
│   ├── EpisodeRow.svelte
│   ├── QualityProfileSelector.svelte
│   ├── SearchInput.svelte
│   ├── LibraryFilters.svelte
│   ├── QueueControls.svelte
│   ├── HistoryRow.svelte
│   ├── ServiceControlCard.svelte
│   ├── DiskGauge.svelte
│   ├── UserStatRow.svelte
│   ├── InactiveUserCard.svelte
│   ├── WatchChart.svelte
│   └── LoadingSpinner.svelte
└── stores/
    ├── downloads.ts               ← Live combined queue (3s polling)
    └── system.ts                  ← Service health state (15s polling)
```

## File Placement Rules

| New file type              | Correct location                           |
| -------------------------- | ------------------------------------------ |
| Svelte component           | `src/lib/components/`                      |
| API client                 | `src/lib/api/`                             |
| Svelte store               | `src/lib/stores/`                          |
| New page                   | `src/routes/<name>/+page.svelte`           |
| Page server load function  | `src/routes/<name>/+page.server.ts`        |
| API proxy endpoint         | `src/routes/api/[service]/[...path]/+server.ts` |
| Static asset               | `static/`                                  |
| Documentation              | `docs/`                                    |
| TypeScript types/interfaces| `src/lib/types.ts` (or `src/lib/types/`)   |

## What Never Goes Here

- `.db`, `.sqlite`, or any database files
- Log files anywhere in the repo
- Temp or scratch files
- Hardcoded secrets or IP addresses in any source file
- A second `CLAUDE.md` nested inside a subdirectory

## Gitignore

`.env.local` must be gitignored. Verify before every commit.
`node_modules/`, `.svelte-kit/`, `build/` are also gitignored by default.
