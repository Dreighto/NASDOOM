# API Layer — NASDOOM Dashboard

## Proxy Pattern

All API calls to NAS services go through the SvelteKit server-side proxy at
`/api/[service]/[...path]`. The browser never calls NAS services directly.

```
Browser → /api/sonarr/series
       → src/routes/api/[service]/[...path]/+server.ts
       → http://${NAS_IP}:7882/api/v3/series?apikey=${SONARR_API_KEY}
```

API keys and NAS IPs are read from `.env.local` on the K12. They never touch the client.

## API Clients (`src/lib/api/`)

Each client exposes typed async functions. They call the local proxy (`/api/<service>/...`),
not the NAS directly. This means clients work identically in browser and SSR contexts.

---

### sonarr.ts — port 7882

Auth: `X-Api-Key` header (set by proxy, not client).

| Function | Endpoint | Purpose |
| -------- | -------- | ------- |
| `getSeries()` | `GET /api/v3/series` | All TV shows in library |
| `lookupSeries(term)` | `GET /api/v3/series/lookup?term=` | Search for new shows |
| `addSeries(payload)` | `POST /api/v3/series` | Add a show to library |
| `getEpisodes(seriesId)` | `GET /api/v3/episode?seriesId=` | Episodes for a show |
| `getQueue()` | `GET /api/v3/queue` | Active download queue |
| `getQualityProfiles()` | `GET /api/v3/qualityprofile` | Available quality profiles |

---

### radarr.ts — port 7881

Auth: `X-Api-Key` header (set by proxy).

| Function | Endpoint | Purpose |
| -------- | -------- | ------- |
| `getMovies()` | `GET /api/v3/movie` | All movies in library |
| `lookupMovie(term)` | `GET /api/v3/movie/lookup?term=` | Search for new movies |
| `addMovie(payload)` | `POST /api/v3/movie` | Add a movie to library |
| `getQueue()` | `GET /api/v3/queue` | Active download queue |
| `getQualityProfiles()` | `GET /api/v3/qualityprofile` | Available quality profiles |

---

### sabnzbd.ts — port 8171

Auth: `apikey` query param (set by proxy).

| Function | Endpoint | Purpose |
| -------- | -------- | ------- |
| `getQueue()` | `GET /api?mode=queue` | Active download queue |
| `getHistory()` | `GET /api?mode=history` | Completed downloads |
| `pauseQueue()` | `GET /api?mode=pause` | Pause all downloads |
| `resumeQueue()` | `GET /api?mode=resume` | Resume downloads |
| `deleteItem(id)` | `GET /api?mode=delete&id=` | Remove an item |

---

### nzbget.ts — port TBD

Auth: HTTP Basic Auth (set by proxy). JSON-RPC API.

| Function | Method | Purpose |
| -------- | ------ | ------- |
| `listGroups()` | `listgroups` | Active download list |
| `getHistory()` | `history` | Completed downloads |
| `pauseDownload()` | `pausedownload` | Pause queue |
| `resumeDownload()` | `resumedownload` | Resume queue |

---

### plex.ts — port 32400

Auth: `X-Plex-Token` header (set by proxy).

| Function | Endpoint | Purpose |
| -------- | -------- | ------- |
| `getLibraries()` | `GET /library/sections` | All libraries |
| `getLibraryItems(id)` | `GET /library/sections/{id}/all` | Items in a library |
| `getSessions()` | `GET /status/sessions` | Active streams |

---

### tautulli.ts — port 8181

Auth: `apikey` query param (set by proxy).

| Function | Endpoint | Purpose |
| -------- | -------- | ------- |
| `getActivity()` | `GET /api/v2?cmd=get_activity` | Current Plex streams |
| `getHomeStats()` | `GET /api/v2?cmd=get_home_stats` | Library summary stats |
| `getPlaysByDate()` | `GET /api/v2?cmd=get_plays_by_date` | Play history (30 days) |
| `getUsersTable()` | `GET /api/v2?cmd=get_users_table` | User list + play stats |

---

## Stores (`src/lib/stores/`)

### downloads.ts

Polls SABnzbd and NZBGet every **3 seconds**. Merges both queues into a single normalized list.
Exposes a readable Svelte store. Pages subscribe — no manual fetch calls in page components.

Normalized download item shape:
```typescript
interface DownloadItem {
  id: string;
  name: string;
  source: 'sabnzbd' | 'nzbget';
  status: 'downloading' | 'paused' | 'queued';
  progressPercent: number;
  sizeTotal: number;
  sizeRemaining: number;
  speedMBps: number;
  etaSeconds: number | null;
}
```

### system.ts

Polls all 6 service health endpoints every **15 seconds**. A service is considered healthy if
it returns a 200 response; any error marks it as down.

```typescript
interface SystemHealth {
  sonarr: boolean;
  radarr: boolean;
  sabnzbd: boolean;
  nzbget: boolean;
  plex: boolean;
  tautulli: boolean;
  lastChecked: Date;
}
```

## Error Handling Rules

- All API clients must handle network errors gracefully — a service being down should mark it
  as unavailable, not throw an uncaught error.
- The proxy returns structured error responses: `{ error: string, status: number }`.
- Components display an error or offline state — they never crash on API failure.
- The `system.ts` store is the single source of truth for service health across all pages.
