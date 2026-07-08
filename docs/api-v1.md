# NASDOOM BFF — v1 API (as-built)

The authoritative contract for the iOS app. This documents what the backend **actually
returns**, captured from the live endpoints and verified by the per-surface verification
workflows. Where this differs from the older `design/api-contract.md` (written before the
build), **this file wins** — that doc is design rationale; this is reality.

- **Base URL:** `https://room.taila28611.ts.net:8479` (Tailscale serve → SvelteKit BFF on `room`)
- **Auth:** none at the BFF edge (tailnet-private). The BFF injects every upstream's
  credentials server-side; the app never holds a Plex token, arr key, or indexer key.
- **All timestamps:** ISO-8601 (`generatedAt` on every aggregate).

## Conventions

### Degradation `Section<T>`

Aggregate surfaces return a whole-200 with independently-degrading sections:

```jsonc
{ "id": "continue-watching", "status": "ok" | "degraded" | "error", "data": T | null, "error?": { "code", "message" } }
```

A single dead upstream sets its section to `error`/`degraded`; it never 502s the whole call.
`degraded` = partial (e.g. one of two arrs down).

### Error envelope

Whole-request faults only: `{ "error": { "code", "message", "detail?" } }` with a 4xx/5xx.

### Images

- **Plex** posters/art → relative path under `/v1/img/plex/...`; the app prepends the base URL.
  Optional `?w=<px>` resizes via Plex's transcoder. Token injected server-side.
- **TMDB** posters (OMNI/REQUESTS) → absolute `https://image.tmdb.org/...` URLs (public CDN).

### Canonical title key

`tmdb:{movie|tv}:{id}`, or `tvdb:tv:{id}` fallback when a series has no TMDB id.

---

## HEALTH

### `GET /v1/health`

Service rollup. `{ generatedAt, services: ServiceHealth[], summary }`.

- `ServiceHealth`: `{ id, configured: bool, reachable: bool, ms: number|null, detail?: string, error?: string }`
- `summary`: `{ total, reachable, down, notConfigured }`
- 8 services: plex, sonarr, radarr, prowlarr, sabnzbd, nzbget _(dormant, not configured)_, tautulli, jellyseerr.

---

## QUEUE

### `GET /v1/queue`

Unified download/import queue. `{ generatedAt, items: QueueItem[], global, lanes }`.

- `QueueItem`: `{ id, source: 'sab'|'arr-import', status, title, progress: 0..1, bytesRemaining, etaSeconds, canSpeedCap: false }` (Usenet-only; SAB nzo_id or `service:recordId`).
- `global`: `{ speedBytesPerSec, paused, speedLimitPercent, downloading, totalBytesRemaining }`
- `lanes`: `[{ id: 'sabnzbd'|'sonarr'|'radarr', ok: bool }]`

### `GET /v1/queue/stream` (SSE)

Live frames. `event: hello` on connect, then `event: queue` every ~1.5s carrying the full
`GET /v1/queue` body; `:keepalive` comments. One shared server poller fans out to all clients.

### `POST /v1/queue/command` — global

Body `{ action: 'pause'|'resume'|'speedcap', value?: number, unit?: 'percent'|'mbps' }`.
`speedcap` value 0 = unlimited. → `{ ok, action, target: 'global', error? }` (422 on upstream reject).

### `POST /v1/queue/{id}/command` — per item

Body `{ action: 'pause'|'resume'|'cancel'|'priority', value?: number }`. Stage-aware: SAB
items take all four; `arr-import` items take `cancel` only (others → 422 `unsupported_on_import_lane`).

---

## HOME

### `GET /v1/home`

Front-door dashboard. `{ generatedAt, hero, sections: Section[] }`.

- `hero`: `{ ratingKey, type, title, subtitle?, year?, poster?, summary?, backdrop?, state: 'resume'|'featured', progress? }` — a state pick: top of continue-watching (`resume`), else the newest recently-added **movie/show** (`featured`), falling back to the newest item. `type` is the raw Plex type (movie/episode/season/show) — note HOME cards use `type`, OMNI titles use `kind` (movie/tv).
- Sections (in order): `live-activity` (queue summary), `continue-watching` (`TitleCard[]` with `progress`), `pending-requests` (`{ count, items }`; items carry `{ id, type, tmdbId, title?, status, requestedBy? }`), `recently-added` (`TitleCard[]`).
- `TitleCard`: `{ ratingKey?, type, title, subtitle?, year?, poster?, progress?, detail? }`. Poster = `/v1/img/plex/...`.
  `detail` = `{ kind:'movie'|'tv', tmdbId }` for tapping into `/v1/title` (episodes/seasons resolve to their show); absent when a Plex item has no tmdb guid.

### `GET /v1/img/plex/{path}?w={px}`

Image proxy. **Allowlisted** to `library/metadata/{id}/{thumb|art|poster|banner|composite}` only —
any other path → 400 (prevents the token from reaching the rest of the Plex API). Returns the
image bytes (24h cache) or 502.

---

## OMNI

### `GET /v1/omni?q={query}`

Unified cross-source search. `{ generatedAt, query, titles: OmniTitle[], sources }`.

- `OmniTitle`: `{ key, kind: 'movie'|'tv', title, year?, overview?, poster?, ids: {tmdb?,tvdb?,imdb?}, presence: { inLibrary, managed, acquirable: bool|null }, badge: 'in_library'|'managed'|'discover', plex?: {ratingKey}, radarr?: {id,hasFile,qualityProfileId}, sonarr?: {id,tvdbId?}, score }`
- `acquirable` is `null` in the list (resolved lazily via `/releases`). The client filters this
  one set into the Library / Films / TV lenses by `presence` + `kind`.
- `sources`: `[{ id: 'jellyseerr'|'radarr'|'sonarr', ok }]`.

### `GET /v1/omni/releases?q={title}&kind={movie|tv}&imdb={tt..}&tvdb={n}&key={...}`

Resolves `acquirable` for one title via Prowlarr. `{ ok, degraded, key?, count, releases: Release[] }`.

- `Release`: `{ title, size, grabs, indexer, indexerId, guid, protocol, categories: number[], quality?, matchedBy: 'imdb'|'tvdb'|'fuzzy' }`. The apikey-bearing downloadUrl never leaves the
  server; the grab handle is `{guid, indexerId}`. `degraded:true` on Prowlarr timeout (4s budget).

### `POST /v1/omni/add`

Body `{ kind, tmdbId?|tvdbId?, qualityProfileId?, rootFolderPath?, monitored?, searchNow?, gated?, requestedBy? }`.
`searchNow` triggers a download **only** on explicit `true`. → `{ ok, key, managed, arrId, searchTriggered, gated?, sizeText? }`.

- **Storage gate.** A TV series with 2+ seasons or 12+ episodes is auto-**held**: added
  UNMONITORED + tagged `nd-gated` + no search (`gated:true, sizeText:"5 seasons · 60 episodes"`).
  It surfaces in REQUESTS as `needs_approval` until the operator approves.
- **`gated:true`** forces a hold for ANY title (movie or TV) regardless of size — the helper-bot
  path for a friend's request. **`requestedBy`** (friend display name) attributes the held item on
  the approval card (recorded in `data/gated-requests.json`, cleared on approve/decline).
- `409 already_managed` (with the existing `arrId`) if the title is already in the arr.
- Missing id → 400. For a requested (friend) title, approve via REQUESTS instead.
- `503 anime_check_unavailable` — the content-type (anime) check couldn't reach metadata even
  after a retry; the add fails LOUD rather than guessing (a guess could misroute an anime into
  /tv with the wrong profile). Safe to retry.

---

## REQUESTS

### `GET /v1/requests?filter={all|pending|approved|...}&take={n}`

Friend-request concierge. `{ generatedAt, ok, counts, requests: RequestItem[] }`. `ok:false`
means the request-list upstream was unreachable (distinct from a genuine empty list — don't
render "no requests" when `ok` is false).

- `RequestItem`: `{ id, requestedBy, kind, tmdbId, title, year?, poster?, state, stateLabel, source: 'auto'|'manual', progress?, plexUrl?, since?, gatedArrId?, gatedService?, sizeText? }`
- `state` / `stateLabel`: `needs_approval`→"Needs your approval", `awaiting_release`→"Not out yet · grabs on release", `downloading`→"Downloading", `processing`→"Searching for a release" / "Approved · setting up", `partial`→"Partly available", `available`→"Ready to watch", `declined`→"Declined". Approved-but-auto items append " · auto-approved".
- **Gated items** (locally-held Sonarr/Radarr entries, not Jellyseerr requests) lead the list with
  `state:needs_approval`, `gatedArrId`, `gatedService:'sonarr'|'radarr'`, `requestedBy` (friend name
  or "You"), and `sizeText` for series. They release via the gated route below.
- `counts`: Jellyseerr's `{ total, movie, tv, pending, approved, declined, processing, available }`.

### `POST /v1/requests/{id}/{approve|decline}`

Jellyseerr request approve/decline. → `{ ok, id, status }`. Bad id/action → 400; unreachable → 502.

### `POST /v1/requests/gated/{sonarr|radarr}/{arrId}/{approve|decline}`

Release a locally-gated arr item. `approve` → un-tag `nd-gated`, monitor (all episodes for series),
trigger a search; `decline` → delete the held entry. Attribution cleared either way. → `{ ok }`.

---

## CONTROL

### `GET /v1/control`

Operator status + settings. `{ generatedAt, health: <GET /v1/health body>, sections: Section[] }`.

- `profiles` `{ radarr, sonarr }`, each `{ profiles: [{id,name}], rootFolders: [{path,freeBytes,accessible}] }`. Status `degraded` if exactly one arr is down.
- `storage` `Pool[]` = `{ freeBytes, totalBytes, percentFull, paths: string[] }` — sourced from arr
  `/diskspace` (so it has a denominator), media roots only, collapsed to one mergerfs pool.
- `friends` `[{ id, name, requestCount, defaultProfileId: number|null }]` — Jellyseerr requesters.
  (`defaultProfileId` is the firm per-friend control; BFF-managed value lands with the friend-edit UI.)

---

## TITLE

### `GET /v1/title/{movie|tv}/{tmdbId}`

Rich metadata for the tap-a-poster detail view. `{ key, kind, tmdbId, title, year?, tagline?,
overview?, poster?, backdrop?, genres: string[], runtimeText?, rating?, status?, releaseDate?,
seasons?, episodes?, cast: [{name, character?, profile?}], leadCredit?, trailerKey?,
ids: {tmdb, imdb?, tvdb?}, presence: {inLibrary, managed}, plexRatingKey?, plexUrl?, plexWebUrl? }`. `plexUrl` is the iOS deep link that opens the item (not Plex home).

- `poster`/`backdrop`/`cast.profile` are absolute TMDB CDN URLs. `trailerKey` is a YouTube key.
- `runtimeText` is "2h 35m" (movie) or "3 seasons · 19 episodes" (tv). `leadCredit` = director / creator.
- `presence.managed` is an authoritative arr check (not just Jellyseerr mediaInfo). 404 if unknown.

---

## MATCH (Fix Match)

### `GET /v1/match/{ratingKey}?query={text}`

Candidate matches for a Plex library item (what Plex's "Fix Match" offers). `{ ratingKey,
candidates: [{ guid, name, year?, summary?, thumb? }] }`. Optional `query` does a typed title
search. ratingKey must be numeric. `guid` is the Plex match guid (`plex://...`).

### `POST /v1/match/{ratingKey}` body `{ guid, name }`

Apply the chosen match — Plex re-matches the item and refreshes its metadata. → `{ ok, ratingKey }`.

---

## FIND (non-video indexer search)

Raw Prowlarr search for content with no TMDB catalog + no arr on this stack (music, software,
games, books). Search → release list → one-tap grab to SABnzbd. Companion to OMNI (which handles
movies/TV via the TMDB spine).

### `GET /v1/find?q={query}&scope={music|software|games|books}`

`{ ok, degraded, scope, count, items: [{ grabId, title, size, grabs, indexer, ageDays?, category,
protocol }] }`. Sorted by `grabs` (popularity). `grabId` is an opaque, single-use, short-lived
(30 min) handle — the apikey-bearing downloadUrl is cached server-side and NEVER sent to the client
(C5). Scopes map to Newznab categories: music=3000, software=4000, games=1000+4050, books=7000.

### `POST /v1/find/grab` body `{ grabId, share? }` — `share:true` sends it to the portal/Transfer folder

Grabs the release → SABnzbd `addurl` into a SAB category named for the scope (non-arr, so it isn't
swept by Radarr/Sonarr). → `{ ok }`. `410` if the grabId expired (search again). The download then
appears live in the QUEUE surface.

---

## SHARE (friends portal management)

Manage the Filebrowser share portal (files.logueos.xyz) from the app, via a dedicated `nasdoom`
Filebrowser service-admin (creds in BFF env). Friends are scoped to /Transfer; download-only by
default, with an opt-in upload flag. Upload-capable friends still can't overwrite an existing
file, delete anything, browse outside /Transfer, rename, or share (Filebrowser's `Perm.Modify` /
`Perm.Delete` / `Perm.Rename` / `Perm.Share` stay `false` regardless of the upload flag).

### `GET /v1/share/friends` → `{ friends: [{ id, name }] }`

### `POST /v1/share/friends` body `{ name, upload? }` → `{ username, password }`

Creates a friend account (14-char password) and returns the login to hand out. `upload` defaults
to `false` (download-only, the original behavior) — set `true` to let this friend drop new files
into /Transfer. 400 if name missing.

### `DELETE /v1/share/friends/{id}` → `{ ok }`

Revokes a friend. 403 if the id is the admin/service account (protected).

### `GET /v1/share/files` → `{ items: [{ name, size, isDir, modified? }] }` — the shared folder contents

### `DELETE /v1/share/files` body `{ name }` → `{ ok }` — remove an item from the shared folder

---

## PROFILES (quality selection on add)

### `GET /v1/profiles?kind=movie|tv` → `{ profiles: [{ id, name }], defaultId }`

Quality profiles to pick from when adding, + the recommended default. Default defers to the operator's regular flow — Jellyseerr's configured default server
(`activeProfileId` + `activeDirectory`) per service, so quality + root folder match the real instance
(e.g. regular TV → /tv, not the first-listed /anime). Falls back to an HD-preferring pick if Jellyseerr is down. Pass the chosen `qualityProfileId`
to `POST /v1/omni/add`.

---

## DISCOVER (Home discover feed)

### `GET /v1/discover` → `{ sections: [{ id, title, items: [{ kind, tmdbId, title, year?, poster?, inLibrary, managed }] }] }`

`managed` = requested/monitored but not yet downloaded (Jellyseerr status pending/processing); `inLibrary` = partially/fully available. Same orthogonal pair as OMNI's `presence`.

Trending + Popular Movies + Popular TV from Jellyseerr (TMDB). Cards carry (kind, tmdbId) → open the
same TitleDetail/add flow (quality-profile picker included).

---

## QUEUE clear-all

### `POST /v1/queue/clear` → `{ ok, cleared }`

Cancels EVERY active download in one shot — SAB queue (`delete=all` + files) + both arr import lanes.
`cleared` = count removed. Gate behind a confirm in the client (destructive).

---

## MANAGE (edit the version of an in-library title — Radarr/Sonarr interactive search)

### `GET /v1/manage/{movie|tv}/{tmdbId}` → `{ arrId, title, monitored, qualityProfileId, hasFile, files: [{ fileId, quality, score, languages, audioLanguages, audioCodec, audioChannels, subtitles, size, sizeText, relativePath }] }`

Current file diagnostic — surfaces language/audio/subtitle so a bad grab (e.g. German dual-lang, audio ger/eng, subs ger) is obvious. Movies now; TV (per-episode) pending.

### `GET /v1/manage/{movie|tv}/{tmdbId}/releases` → `{ releases: [{ grabId, title, quality, size, sizeText, languages, seeders?, score, scoreDelta?, indexer, approved, rejections }], context }`

`scoreDelta` = release customFormatScore − current file score (+ upgrade / − downgrade). `context` = `{ currentFileScore, cutoffFormatScore, minUpgradeFormatScore, hasFile }` for the cutoff arc + upgrade badges (TRaSH scoring).

### `POST /v1/manage/{movie|tv}/{tmdbId}/qualityprofile` body `{ qualityProfileId }` → `{ ok }`

Switch the title's quality profile (picks an existing one; never authors formats).

### `POST /v1/manage/{movie|tv}/{tmdbId}/monitor` body `{ monitored }` → `{ ok }`

Toggle monitoring.

Interactive search — every candidate release. `approved`=Radarr would auto-grab (no rejections); `languages` lets the client filter English vs German. `grabId` is opaque (guid+indexerId cached 30min).

### `POST /v1/manage/grab` body `{ grabId }` → `{ ok }`

Manually grab the chosen release (overrides profile/upgrade rejections).

### `POST /v1/manage/delete` body `{ kind, fileId }` → `{ ok }`

Delete a bad file.

---

## Deferred for v1 (not yet built)

- OMNI **Files** lens (non-video Prowlarr categories) and the full TMDB-`/find` fuzzy-reconcile
  (current `matchedBy:'fuzzy'` is a word-boundary name match; id-match covers ~97%).
- Per-friend quality-profile **write** + a BFF friends/users table (CONTROL exposes the read shape).
- APNs registration, in-app player (handoff/cast only), file-collaboration surfaces, NZBGet (dormant),
  Tdarr/transcode lane, Plex Watchlist action.

> Deploy: edit `src/` → `npm run build` → `sudo systemctl restart nasdoom`. Source on branch
> `feat/bff-v1-skeleton`.
