# Component Inventory — NASDOOM Dashboard

All components live in `src/lib/components/`. They are reusable, stateless where possible,
and styled with design tokens from `src/app.css`. No component fetches data directly —
data flows in via props or stores.

---

## Navigation

### NavBar.svelte
Fixed top bar. Shows current page title and a row of service status pips (one per service).
- Props: `title: string`
- Data: reads `system` store for service health
- Height: 56px. Background: `--nav`.

### BottomNav.svelte
Fixed bottom tab bar. 6 tabs: Home, Search, Library, Downloads, System, Analytics.
- Props: none (reads current route internally via SvelteKit `$page`)
- Active tab: `--orange` icon + label. Inactive: `--subtle`.
- Height: 56px + safe-area-inset-bottom. Background: `--nav`.

---

## Layout Primitives

### PageHeader.svelte
Page title block. Sits below NavBar, above page content.
- Props: `title: string`, `subtitle?: string`
- Typography: `title` → Rajdhani 600 24px, `subtitle` → Rajdhani 400 14px `--subtle`.

### SectionLabel.svelte
Section header within a page. Optional item count badge.
- Props: `label: string`, `count?: number`
- Typography: Rajdhani 600 12px uppercase `--subtle`. Count: Space Mono `--orange`.

### LoadingSpinner.svelte
CSS-animated SVG circle (stroke-dasharray). No dependencies.
- Props: `size?: number` (diameter px, default 24), `color?: string` (default `var(--orange)`)

---

## Data Display

### StatTile.svelte
Single stat in a tile. Used in dashboard summary rows.
- Props: `label: string`, `value: string | number`, `unit?: string`, `color?: string`
- Layout: label (Rajdhani 12px `--subtle`) above value (Space Mono 24px, color defaults to `--text`).
- Background: `--tile`. Border-radius: 8px.

### StatusBadge.svelte
Inline pill showing a status string. Color-coded by status value.
- Props: `status: string`
- Mapping: `'active'` / `'downloading'` → `--orange`; `'paused'` → `--amber`; `'error'` → `--pink`; `'completed'` → `--blue`; default → `--subtle`.

### ServicePill.svelte
Service name with a health dot. Used in NavBar pips and System page.
- Props: `name: string`, `healthy: boolean`
- Dot: 6px circle, `--orange` if healthy, `--pink` if not.

### DiskGauge.svelte
Disk space progress bar. Shows used/total with a label.
- Props: `label: string`, `usedGB: number`, `totalGB: number`
- Bar fill: `--amber` below 80%, `--pink` at 80%+. Background: `--muted`. Radius: 4px.

---

## Media

### MediaCard.svelte
Movie or show card. Used in Search results and Library grid.
- Props: `title: string`, `year?: number`, `posterUrl?: string`, `status?: string`, `type: 'movie' | 'show'`
- Layout: poster image (aspect 2:3) + title + year. Badge overlay for status if present.
- Background: `--tile`. Radius: 8px.

### EpisodeRow.svelte
Single episode row inside a show detail view.
- Props: `episode: number`, `season: number`, `title: string`, `airDate?: string`, `status: string`
- Layout: S01E01 label (Space Mono `--subtle`) + title + status badge. Full-width row.

---

## Downloads

### DownloadCard.svelte
Active download item card. Shows name, progress bar, speed, and ETA.
- Props: `item: DownloadItem` (see `api-layer.md` for type)
- Progress bar: `--orange` fill, `--muted` background. Speed + ETA: Space Mono `--subtle`.
- Background: `--tile`. Radius: 8px.

### HistoryRow.svelte
Completed download row. Shows name, completion time, size.
- Props: `name: string`, `completedAt: Date`, `sizeGB: number`, `source: 'sabnzbd' | 'nzbget'`
- Full-width row. No background. Divider line: `--border`.

### QueueControls.svelte
Pause/resume buttons and source toggle (SABnzbd / NZBGet / Both).
- Props: `onPause: () => void`, `onResume: () => void`, `source: 'sabnzbd' | 'nzbget' | 'all'`, `onSourceChange: (s) => void`

---

## Search

### SearchInput.svelte
Text input with submit button. Used on Search page.
- Props: `placeholder?: string`, `onSubmit: (query: string) => void`, `loading?: boolean`
- Height: 48px. Background: `--surface`. Border: `--border`. Focus ring: `--orange`.

### QualityProfileSelector.svelte
Dropdown for selecting a Sonarr or Radarr quality profile before adding media.
- Props: `profiles: QualityProfile[]`, `selected: number`, `onChange: (id: number) => void`

---

## Library

### LibraryFilters.svelte
Filter bar: type toggle (movies / shows) + status filter + text search.
- Props: `type: 'movie' | 'show'`, `status: string`, `query: string`, `onChange: (filters) => void`
- Layout: horizontal scroll row of filter chips on mobile.

---

## System

### ServiceControlCard.svelte
Service health card with a restart button.
- Props: `name: string`, `healthy: boolean`, `onRestart: () => void`
- Background: `--surface`. Border left: 3px `--orange` if healthy, `--pink` if not.

---

## Analytics

### UserStatRow.svelte
Per-user play count row for the Analytics page.
- Props: `username: string`, `plays: number`, `lastSeen: Date`
- Layout: username (Rajdhani) + plays (Space Mono `--orange`) + last seen (Space Mono `--subtle`).

### InactiveUserCard.svelte
Flagged inactive user with a revoke-access button.
- Props: `username: string`, `lastSeen: Date`, `onRevoke: () => void`
- Background: `--tile`. Border: 1px `--pink` (flagged state).

### WatchChart.svelte
Plays-per-day SVG bar chart. Last 30 days from Tautulli.
- Props: `data: Array<{ date: string, count: number }>`
- Inline SVG. Bars: `--orange`. X-axis labels: every 5th day, Space Mono `--subtle` small.
- Width: 100%. Height: 160px. Background: `--tile`. Radius: 8px. Padding: 12px.
- No charting library — pure inline SVG.
