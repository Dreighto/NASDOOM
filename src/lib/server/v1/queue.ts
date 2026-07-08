// NASDOOM BFF — unified QUEUE aggregation.
//
// Two lanes, joined on downloadId (00-backend-blueprint C2):
//   - download : SABnzbd (NZBGet dormant — empty URL)
//   - arr-import: Sonarr/Radarr trackedDownloadState
//
// An arr-managed grab appears in BOTH SAB and the arr queue while downloading; once SAB
// finishes, it leaves SAB and the arr imports it. We merge on downloadId so the app shows
// ONE item per download, reflecting its current stage. Manual grabs (music/software) are
// SAB-only. Usenet-only — no torrents, no per-item speed cap (C1/C3).

import { callUpstream } from './upstream';
import { get, num, str } from './_util';
import type { QueueItem, QueueStatus, ServiceId } from './types';

export interface QueueGlobal {
	speedBytesPerSec: number;
	paused: boolean;
	/** SAB global speed cap as a percent (0 = unlimited), or null if unknown */
	speedLimitPercent: number | null;
	downloading: number;
	totalBytesRemaining: number;
}

export interface QueueResponse {
	generatedAt: string;
	items: QueueItem[];
	/** recently imported → added to Plex (last ~45 min), so the full download→import→Plex arc stays
	 *  visible instead of the item vanishing the instant the arr imports it. */
	recent: QueueItem[];
	global: QueueGlobal;
	/** per-lane reachability so the UI can degrade honestly (C7) */
	lanes: { id: ServiceId; ok: boolean }[];
}

// ── helpers ──────────────────────────────────────────────────────────────
/** "1:03:21" / "00:03:21" / "21" → seconds */
const hmsToSec = (v: unknown): number | null => {
	const s = String(v ?? '').trim();
	if (!s || s === '0:00:00') return s === '0:00:00' ? 0 : null;
	const parts = s.split(':').map((p) => parseInt(p, 10));
	if (parts.some((p) => Number.isNaN(p))) return null;
	return parts.reduce((acc, p) => acc * 60 + p, 0);
};
function mapSabStatus(s: string): QueueStatus {
	switch ((s || '').toLowerCase()) {
		case 'downloading':
			return 'downloading';
		case 'paused':
			return 'paused';
		case 'queued':
		case 'grabbing':
		case 'fetching':
			return 'queued';
		case 'checking':
		case 'verifying':
		case 'repairing':
		case 'extracting':
		case 'moving':
			return 'importing';
		case 'completed':
			return 'completed';
		case 'failed':
			return 'failed';
		default:
			return 'downloading';
	}
}

/** Canonical granular stage from SAB's raw status (preserves post-processing detail). */
function sabStage(s: string): string {
	switch ((s || '').toLowerCase()) {
		case 'downloading':
			return 'downloading';
		case 'paused':
			return 'paused';
		case 'queued':
		case 'grabbing':
		case 'fetching':
			return 'queued';
		case 'checking':
		case 'verifying':
			return 'verifying';
		case 'repairing':
			return 'repairing';
		case 'extracting':
		case 'unpacking':
			return 'extracting';
		case 'moving':
			return 'moving';
		case 'completed':
			return 'done';
		case 'failed':
			return 'failed';
		default:
			return 'downloading';
	}
}

/** Canonical granular stage from the arr's trackedDownloadState (+ the record status as a backstop).
 *  `trackedDownloadStatus` ('ok' | 'warning' | 'error') is the arr's own signal that an import is
 *  BLOCKED, not just queued — e.g. a rejected quality upgrade, a naming mismatch, a manual-import-required
 *  case. Without reading it, a permanently-stuck import looks identical to "about to import any second,"
 *  which is exactly the "stuck at 100% with no explanation" complaint this fixes. */
function arrStage(state: string, status: string, trackedStatus: string): string {
	const s = (state || '').toLowerCase();
	const q = (status || '').toLowerCase();
	const ts = (trackedStatus || '').toLowerCase();
	if (s === 'importpending' || s === 'importblocked') {
		return ts === 'ok' || !ts ? 'importpending' : 'importblocked';
	}
	if (s.includes('import')) return s === 'imported' ? 'done' : 'importing';
	if (s.includes('fail') || q === 'failed') return 'failed';
	// The download is FINISHED (arr status=completed) but trackedDownloadState hasn't flipped to
	// importPending yet — advance to the import phase instead of regressing to 'downloading' and hanging.
	if (q === 'completed') return ts === 'ok' || !ts ? 'importpending' : 'importblocked';
	if (s === 'downloading' || q === 'downloading') return 'downloading';
	if (q === 'paused') return 'paused';
	return 'queued';
}

/** Human-readable reason an import is blocked, pulled from the arr's statusMessages (preferred —
 *  specific, e.g. "Not a Custom Format upgrade…") falling back to errorMessage. Undefined when
 *  there's nothing to show (trackedDownloadStatus === 'ok'). */
function blockReasonOf(rec: unknown): string | undefined {
	const msgs = get(rec, 'statusMessages');
	if (Array.isArray(msgs) && msgs.length > 0) {
		const inner = get(msgs[0], 'messages');
		if (Array.isArray(inner) && inner.length > 0) return str(inner[0]);
	}
	const err = str(get(rec, 'errorMessage'));
	return err && err.length > 0 ? err : undefined;
}

function mapArr(state: string, status: string): { st: QueueStatus; importing: boolean } {
	const s = (state || '').toLowerCase();
	const q = (status || '').toLowerCase();
	if (s.includes('import')) return { st: 'importing', importing: true }; // importPending / importing / importBlocked
	if (s === 'imported') return { st: 'completed', importing: true };
	if (s.includes('fail') || q === 'failed') return { st: 'failed', importing: false };
	// Download complete, awaiting/doing import — treat as the import phase (importing) so it REPLACES
	// the SAB row and advances past 'downloading', rather than lingering as a stuck download.
	if (q === 'completed') return { st: 'importing', importing: true };
	if (s === 'downloading' || q === 'downloading') return { st: 'downloading', importing: false };
	if (q === 'paused') return { st: 'paused', importing: false };
	if (q === 'queued') return { st: 'queued', importing: false };
	return { st: 'downloading', importing: false };
}

// ── lane fetchers ────────────────────────────────────────────────────────
async function sabLane(): Promise<{
	items: QueueItem[];
	global: Partial<QueueGlobal>;
	ok: boolean;
}> {
	const r = await callUpstream('sabnzbd', '/api', { query: { mode: 'queue', output: 'json' } });
	if (!r.ok || !r.json) return { items: [], global: {}, ok: false };
	const q = get(r.json, 'queue') ?? {};
	const rawSlots = get(q, 'slots');
	const slots = Array.isArray(rawSlots) ? rawSlots : []; // a bad-but-200 shape must not throw
	const items: QueueItem[] = slots.map((raw) => {
		const mb = num(get(raw, 'mb'));
		const mbleft = num(get(raw, 'mbleft'));
		const id = String(get(raw, 'nzo_id') ?? '');
		return {
			id,
			downloadId: id,
			source: 'sab',
			title: String(get(raw, 'filename') ?? ''),
			status: mapSabStatus(String(get(raw, 'status') ?? '')),
			stage: sabStage(String(get(raw, 'status') ?? '')),
			progress: Math.max(0, Math.min(1, num(get(raw, 'percentage')) / 100)),
			sizeBytes: Math.round(mb * 1e6),
			bytesRemaining: Math.round(mbleft * 1e6),
			etaSeconds: hmsToSec(get(raw, 'timeleft')),
			priority: null,
			canSpeedCap: false
		};
	});
	return {
		items,
		global: {
			speedBytesPerSec: Math.round(num(get(q, 'kbpersec')) * 1000),
			paused: Boolean(get(q, 'paused')),
			speedLimitPercent: num(get(q, 'speedlimit')) || 0
		},
		ok: true
	};
}

/** Pull the poster URL out of an arr series/movie `images` array (prefer the direct remote URL).
 * The arr hands back the full-res `/t/p/original/` TMDB URL; shrink it to a poster size so the app
 * can cache it into the Live Activity container quickly (a big original can outlast a fast download). */
function posterOf(rec: unknown, key: 'series' | 'movie'): string | undefined {
	const imgs = get(get(rec, key), 'images');
	if (!Array.isArray(imgs)) return undefined;
	const p = imgs.find((i) => str(get(i, 'coverType')) === 'poster');
	const url = str(get(p, 'remoteUrl')) ?? str(get(p, 'url'));
	return url?.replace(/\/t\/p\/[^/]+\//, '/t/p/w342/');
}

async function arrLane(service: 'sonarr' | 'radarr'): Promise<{ items: QueueItem[]; ok: boolean }> {
	// include the series/movie so each record carries poster art for the queue + Live Activity.
	const includeKey = service === 'sonarr' ? 'includeSeries' : 'includeMovie';
	const r = await callUpstream(service, '/api/v3/queue', {
		query: { pageSize: '100', [includeKey]: 'true' }
	});
	if (!r.ok || !r.json) return { items: [], ok: false };
	const rawRecords = get(r.json, 'records');
	const records = Array.isArray(rawRecords) ? rawRecords : []; // bad-but-200 shape must not throw
	const items: QueueItem[] = records.map((rec) => {
		const size = num(get(rec, 'size'));
		const sizeleft = num(get(rec, 'sizeleft'));
		const { st, importing } = mapArr(
			String(get(rec, 'trackedDownloadState') ?? ''),
			String(get(rec, 'status') ?? '')
		);
		const did = String(get(rec, 'downloadId') ?? '').toLowerCase();
		const trackedStatus = String(get(rec, 'trackedDownloadStatus') ?? '');
		const stage = arrStage(
			String(get(rec, 'trackedDownloadState') ?? ''),
			String(get(rec, 'status') ?? ''),
			trackedStatus
		);
		return {
			id: `${service}:${get(rec, 'id')}`,
			downloadId: did || undefined,
			source: importing ? 'arr-import' : 'sab',
			title: String(get(rec, 'title') ?? ''),
			poster: posterOf(rec, service === 'sonarr' ? 'series' : 'movie'),
			tmdbId: num(get(get(rec, service === 'sonarr' ? 'series' : 'movie'), 'tmdbId')) || undefined,
			quality: str(get(get(get(rec, 'quality'), 'quality'), 'name')),
			status: st,
			stage,
			blockReason: stage === 'importblocked' ? blockReasonOf(rec) : undefined,
			progress:
				size > 0 ? Math.max(0, Math.min(1, (size - sizeleft) / size)) : st === 'completed' ? 1 : 0,
			sizeBytes: size,
			bytesRemaining: sizeleft,
			etaSeconds: hmsToSec(get(rec, 'timeleft')),
			priority: null,
			canSpeedCap: false
		};
	});
	return { items, ok: true };
}

/** Recently imported items (last ~45 min) from arr history — the "added to Plex" completion so the
 *  full download → import → Plex arc stays visible instead of vanishing at import. */
async function recentImports(service: 'sonarr' | 'radarr'): Promise<QueueItem[]> {
	const mediaKey = service === 'sonarr' ? 'series' : 'movie';
	const include =
		service === 'sonarr' ? 'includeSeries=true&includeEpisode=true' : 'includeMovie=true';
	const r = await callUpstream(
		service,
		`/api/v3/history?page=1&pageSize=40&sortKey=date&sortDirection=descending&eventType=3&${include}`
	);
	if (!r.ok || !r.json) return [];
	const records = Array.isArray(get(r.json, 'records'))
		? (get(r.json, 'records') as unknown[])
		: [];
	const cutoff = Date.now() - 45 * 60_000;
	const out: QueueItem[] = [];
	const seen = new Set<string>();
	for (const rec of records) {
		const date = str(get(rec, 'date'));
		if (!date) continue;
		if (new Date(date).getTime() < cutoff) break; // date-desc → the rest are older too
		const media = get(rec, mediaKey);
		const title = str(get(media, 'title')) ?? 'Title';
		// one card per movie / per series-season, newest import wins
		let key: string;
		let label = title;
		if (service === 'sonarr') {
			const season = num(get(get(rec, 'episode'), 'seasonNumber'));
			key = `s:${get(media, 'id')}:${season}`;
			label = `${title} · Season ${season}`;
		} else {
			key = `m:${get(media, 'id')}`;
		}
		if (seen.has(key)) continue;
		seen.add(key);
		out.push({
			id: `recent:${service}:${key}`,
			source: 'arr-import',
			title: label,
			status: 'completed',
			stage: 'done',
			progress: 1,
			canSpeedCap: false,
			poster: posterOf(rec, mediaKey),
			inPlex: true,
			completedAt: date,
			tmdbId: num(get(media, 'tmdbId')) || undefined,
			quality: str(get(get(get(rec, 'quality'), 'quality'), 'name')),
			isUpgrade: str(get(get(rec, 'data'), 'isUpgrade')) === 'True'
		});
	}
	return out;
}

// ── recent-imports cache (stale-while-revalidate) ──────────────────────────
// The "recently added to Plex" strip changes a few times/hour, but recentImports() is the single
// most expensive upstream call in the frame (arr history hydrates full series+episode records —
// ~350ms/200KB for Sonarr). Polling it on every 1.5s queue frame is wasteful, so we serve the last
// result instantly and refresh in the background once it's older than the TTL. The live queue lanes
// (SAB + arr queues) stay real-time; only this rarely-changing lane is cached.
const RECENT_TTL_MS = 30_000;
let recentCache: { son: QueueItem[]; rad: QueueItem[]; at: number } | null = null;
let recentRefreshing = false;

async function refreshRecent(): Promise<void> {
	if (recentRefreshing) return; // a refresh is already in flight — don't stack arr history calls
	recentRefreshing = true;
	try {
		const [son, rad] = await Promise.all([recentImports('sonarr'), recentImports('radarr')]);
		recentCache = { son, rad, at: Date.now() };
	} catch {
		// keep the last good cache on a failed refresh
	} finally {
		recentRefreshing = false;
	}
}

/** Cached recent-imports lists. Cold start awaits once so the first frame has the strip; afterwards
 *  returns the cached lists instantly and kicks a background refresh when older than RECENT_TTL_MS. */
async function getRecent(): Promise<{ son: QueueItem[]; rad: QueueItem[] }> {
	if (!recentCache) await refreshRecent(); // cold start: populate once so the first frame has the strip
	const c = recentCache;
	if (!c) return { son: [], rad: [] }; // refresh failed on a cold start — empty strip this frame
	if (Date.now() - c.at > RECENT_TTL_MS) void refreshRecent(); // stale → refresh in bg, serve now
	return { son: c.son, rad: c.rad };
}

// ── aggregate + merge ──────────────────────────────────────────────────────
export async function getQueue(): Promise<QueueResponse> {
	const [sab, sonarr, radarr, recentLists] = await Promise.all([
		sabLane(),
		arrLane('sonarr'),
		arrLane('radarr'),
		getRecent()
	]);
	const { son: recSon, rad: recRad } = recentLists;

	// key by normalized downloadId; SAB first, then arr enriches/replaces
	const byId = new Map<string, QueueItem>();
	for (const it of sab.items) byId.set((it.downloadId ?? it.id).toLowerCase(), it);

	for (const it of [...sonarr.items, ...radarr.items]) {
		const key = (it.downloadId ?? it.id).toLowerCase();
		const existing = it.downloadId ? byId.get(key) : undefined;
		if (existing) {
			if (it.source === 'arr-import') {
				byId.set(key, it); // SAB done → show the import stage
			} else {
				existing.title = it.title || existing.title; // still downloading → keep SAB live, nicer title
				existing.poster = existing.poster ?? it.poster; // …but adopt the arr's poster art
			}
		} else {
			byId.set(key, it);
		}
	}

	const items = [...byId.values()];
	const downloading = items.filter((i) => i.status === 'downloading').length;
	const totalBytesRemaining = items.reduce((a, i) => a + (i.bytesRemaining ?? 0), 0);

	// recently added to Plex — drop anything still active (matched by tmdbId) so a just-imported item
	// doesn't show as both "importing" and "added" during the brief overlap.
	const activeTmdb = new Set(items.map((i) => i.tmdbId).filter((t): t is number => !!t));
	const recent = [...recRad, ...recSon]
		.filter((r) => !r.tmdbId || !activeTmdb.has(r.tmdbId))
		.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
		.slice(0, 12);

	return {
		generatedAt: new Date().toISOString(),
		items,
		recent,
		global: {
			speedBytesPerSec: sab.global.speedBytesPerSec ?? 0,
			paused: sab.global.paused ?? false,
			speedLimitPercent: sab.global.speedLimitPercent ?? null,
			downloading,
			totalBytesRemaining
		},
		lanes: [
			{ id: 'sabnzbd', ok: sab.ok },
			{ id: 'sonarr', ok: sonarr.ok },
			{ id: 'radarr', ok: radarr.ok }
		]
	};
}
