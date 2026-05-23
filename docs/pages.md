# Pages — NASDOOM Dashboard

All pages live in `src/routes/`. Each page uses components from `src/lib/components/` and
data from stores or direct API client calls. No page fetches from NAS APIs directly — all
data goes through the proxy (`/api/[service]/...`).

---

## Home — `+page.svelte`

**Purpose:** At-a-glance overview of the full stack.

**Data sources:**
- `system` store — service health
- `downloads` store — active queue summary
- `tautulli.getActivity()` — currently streaming
- `tautulli.getHomeStats()` — library counts

**Layout:**
1. PageHeader — "NASDOOM"
2. Service health row — ServicePill per service (6 total), reads `system` store
3. Download summary — StatTile row: active count, total speed, total ETA
4. Now streaming — StatTile row: active Plex streams count
5. Library stats — StatTile row: movies count, shows count, episodes count

**No actions** on the Home page — read-only overview.

---

## Search & Add — `src/routes/search/+page.svelte`

**Purpose:** Search for movies or shows and add them to Radarr/Sonarr.

**Data sources:**
- `sonarr.lookupSeries(query)` / `radarr.lookupMovie(query)` — search results
- `sonarr.getQualityProfiles()` / `radarr.getQualityProfiles()` — quality options

**Layout:**
1. PageHeader — "Search & Add"
2. Type toggle — Movies / Shows (controls which API is queried)
3. SearchInput — triggers lookup on submit
4. QualityProfileSelector — shown after results load
5. Results grid — MediaCard per result
6. Tap a card → confirm sheet with quality profile → `addSeries()` or `addMovie()`

**Actions:** Add media. Show confirmation on success. Show error state on failure.

---

## Library Management — `src/routes/library/+page.svelte`

**Purpose:** Browse the existing Sonarr/Radarr library and manage items.

**Data sources:**
- `sonarr.getSeries()` / `radarr.getMovies()` — full library

**Layout:**
1. PageHeader — "Library"
2. LibraryFilters — type, status, text search (client-side filter on loaded data)
3. Results grid — MediaCard per item (filtered)
4. Tap a card → detail sheet: episodes list (shows) or movie info + actions

**Actions:** Monitor/unmonitor, delete (with confirmation). No add from this page.

---

## Downloads — `src/routes/downloads/+page.svelte`

**Purpose:** Real-time download queue and completed history.

**Data sources:**
- `downloads` store — live combined queue (3s poll, SABnzbd + NZBGet)
- `sabnzbd.getHistory()` / `nzbget.getHistory()` — completed items

**Layout:**
1. PageHeader — "Downloads"
2. QueueControls — pause/resume + source toggle (SABnzbd / NZBGet / All)
3. Active queue — DownloadCard per item from `downloads` store
4. SectionLabel — "History"
5. History list — HistoryRow per completed item

**Actions:** Pause, resume, delete active items. Source toggle.

---

## System Controls — `src/routes/system/+page.svelte`

**Purpose:** Service health dashboard and disk monitoring.

**Data sources:**
- `system` store — service health (15s poll)
- `sabnzbd.getQueue()` — disk free (SABnzbd reports disk space)
- Plex library API for disk sizes if available

**Layout:**
1. PageHeader — "System"
2. Service cards — ServiceControlCard per service (6 total)
   - Shows healthy/unhealthy state from `system` store
   - Restart button (confirms before acting)
3. SectionLabel — "Disk"
4. Disk gauges — DiskGauge per monitored volume

**Actions:** Restart individual services (with confirmation prompt).

---

## Analytics — `src/routes/analytics/+page.svelte`

**Purpose:** Tautulli library stats and Plex user activity.

**Data sources:**
- `tautulli.getPlaysByDate()` — 30-day play history
- `tautulli.getHomeStats()` — top shows, movies, users
- `tautulli.getUsersTable()` — full user list with play counts and last-seen

**Layout:**
1. PageHeader — "Analytics"
2. WatchChart — plays per day bar chart (30 days)
3. SectionLabel — "Top Content" + summary StatTile row
4. SectionLabel — "Users"
5. User list — UserStatRow per active user
6. SectionLabel — "Inactive" (users not seen in 30+ days)
7. Inactive list — InactiveUserCard per flagged user

**Actions:** Revoke Plex access for inactive users (with confirmation).

---

## Root Layout — `+layout.svelte`

Wraps all pages. Contains:
- NavBar (fixed top)
- Page content slot (with top + bottom padding to clear fixed bars)
- BottomNav (fixed bottom)

Safe area insets applied at layout level — pages do not need to handle them individually.
