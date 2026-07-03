// NASDOOM BFF — REQUESTS surface (the friend-request concierge).
//
// Solves the operator's pain: a friend texts a title, and today the operator hops Jellyseerr
// → Sonarr/Radarr to check it's monitored/grabbed → texts back. REQUESTS folds that into one
// status-aware list (D2a): who asked, what, and a PLAIN-LANGUAGE state derived from the
// Jellyseerr request status + the media availability status, plus one-tap approve/decline.
//
// Jellyseerr requests carry media.{tmdbId,status,downloadStatus,ratingKey} but NO title/poster,
// so each is enriched from /api/v1/{movie|tv}/{tmdbId} (TMDB, cached by Jellyseerr).

import { callUpstream } from './upstream';
import { sizeSummary } from './gate';
import { gatedRequester, clearGated } from './gated-store';

const TMDB_IMG = 'https://image.tmdb.org/t/p/w500';

const arrPoster = (images: unknown): string | undefined => {
	if (!Array.isArray(images)) return undefined;
	const p = images.find((im) => str(get(im, 'coverType')) === 'poster');
	return str(get(p, 'remoteUrl'));
};

const GATED_TAG = 'nd-gated';
async function ndGatedTagId(service: 'sonarr' | 'radarr'): Promise<number | undefined> {
	const r = await callUpstream(service, '/api/v3/tag');
	if (r.ok && Array.isArray(r.json)) {
		const t = r.json.find((x) => get(x, 'label') === GATED_TAG);
		return t ? num(get(t, 'id')) : undefined;
	}
	return undefined;
}
const hasGatedTag = (tags: unknown, tagId: number): boolean =>
	Array.isArray(tags) && tags.some((t) => num(t) === tagId);

/** Locally-gated Sonarr series held for approval, attributed via the gated-requests store. */
export async function listGatedSeries(): Promise<RequestItem[]> {
	const tagId = await ndGatedTagId('sonarr');
	if (tagId === undefined) return [];
	const r = await callUpstream('sonarr', '/api/v3/series');
	if (!r.ok || !Array.isArray(r.json)) return [];
	return (r.json as unknown[])
		.filter((s) => hasGatedTag(get(s, 'tags'), tagId))
		.map((s): RequestItem => {
			const stats = get(s, 'statistics');
			const size = {
				seasons: num(get(stats, 'seasonCount')) ?? 0,
				episodes: num(get(stats, 'episodeCount')) ?? 0
			};
			const arrId = num(get(s, 'id')) ?? 0;
			return {
				id: arrId,
				gatedArrId: arrId,
				gatedService: 'sonarr',
				requestedBy: gatedRequester('sonarr', arrId)?.requestedBy ?? 'You',
				kind: 'tv',
				tmdbId: num(get(s, 'tmdbId')) ?? 0,
				title: str(get(s, 'title')) ?? 'Series',
				year: num(get(s, 'year')),
				poster: arrPoster(get(s, 'images')),
				state: 'needs_approval',
				stateLabel: `Needs your approval · ${sizeSummary(size)}`,
				source: 'manual',
				since: gatedRequester('sonarr', arrId)?.since,
				sizeText: sizeSummary(size)
			};
		});
}

/** Locally-gated Radarr movies held for approval (friend requests forced via the helper bot). */
export async function listGatedMovies(): Promise<RequestItem[]> {
	const tagId = await ndGatedTagId('radarr');
	if (tagId === undefined) return [];
	const r = await callUpstream('radarr', '/api/v3/movie');
	if (!r.ok || !Array.isArray(r.json)) return [];
	return (r.json as unknown[])
		.filter((m) => hasGatedTag(get(m, 'tags'), tagId))
		.map((m): RequestItem => {
			const arrId = num(get(m, 'id')) ?? 0;
			return {
				id: arrId,
				gatedArrId: arrId,
				gatedService: 'radarr',
				requestedBy: gatedRequester('radarr', arrId)?.requestedBy ?? 'You',
				kind: 'movie',
				tmdbId: num(get(m, 'tmdbId')) ?? 0,
				title: str(get(m, 'title')) ?? 'Movie',
				year: num(get(m, 'year')),
				poster: arrPoster(get(m, 'images')),
				state: 'needs_approval',
				stateLabel: 'Needs your approval',
				source: 'manual',
				since: gatedRequester('radarr', arrId)?.since
			};
		});
}

/** Approve (monitor + search) or decline (delete) a locally-gated arr item. */
export async function releaseGated(
	service: 'sonarr' | 'radarr',
	arrId: number,
	action: 'approve' | 'decline'
): Promise<{ ok: boolean }> {
	const kindPath = service === 'sonarr' ? 'series' : 'movie';
	if (action === 'decline') {
		const r = await callUpstream(service, `/api/v3/${kindPath}/${arrId}`, {
			method: 'DELETE',
			query: { deleteFiles: 'true' }
		});
		clearGated(service, arrId);
		return { ok: r.ok };
	}
	const s = await callUpstream(service, `/api/v3/${kindPath}/${arrId}`);
	if (!s.ok || !s.json) return { ok: false };
	const tagId = await ndGatedTagId(service);
	const cur = s.json as Record<string, unknown>;
	const tags = (Array.isArray(get(cur, 'tags')) ? (get(cur, 'tags') as unknown[]) : [])
		.map((t) => num(t))
		.filter((t): t is number => t !== undefined && t !== tagId);
	// only flip the monitored flag + drop the gated tag — rewriting nested arrays (seasons) trips
	// the arr PUT validation (200/202 but silently no-ops).
	const body = { ...cur, monitored: true, tags };
	const upd = await callUpstream(service, `/api/v3/${kindPath}/${arrId}`, { method: 'PUT', body });
	if (!upd.ok) return { ok: false };
	if (service === 'sonarr') {
		// seasons were monitored at add (addOptions.monitor:'all'); ensure every episode is too
		const eps = await callUpstream('sonarr', '/api/v3/episode', {
			query: { seriesId: String(arrId) }
		});
		if (eps.ok && Array.isArray(eps.json)) {
			const ids = eps.json
				.map((e) => num(get(e, 'id')))
				.filter((n): n is number => n !== undefined);
			if (ids.length)
				await callUpstream('sonarr', '/api/v3/episode/monitor', {
					method: 'PUT',
					body: { episodeIds: ids, monitored: true }
				});
		}
		await callUpstream('sonarr', '/api/v3/command', {
			method: 'POST',
			body: { name: 'SeriesSearch', seriesId: arrId }
		});
	} else {
		await callUpstream('radarr', '/api/v3/command', {
			method: 'POST',
			body: { name: 'MoviesSearch', movieIds: [arrId] }
		});
	}
	clearGated(service, arrId);
	return { ok: true };
}

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
const yearOf = (d: unknown): number | undefined => {
	const s = str(d);
	return s && s.length >= 4 ? num(s.slice(0, 4)) : undefined;
};
const tmdbPoster = (p: unknown): string | undefined => {
	const s = str(p);
	return s ? `${TMDB_IMG}${s}` : undefined;
};

type ReqState =
	| 'needs_approval'
	| 'awaiting_release'
	| 'downloading'
	| 'processing'
	| 'partial'
	| 'available'
	| 'declined';

export interface RequestItem {
	id: number;
	requestedBy: string;
	kind: 'movie' | 'tv';
	tmdbId: number;
	title: string;
	year?: number;
	poster?: string;
	state: ReqState;
	stateLabel: string;
	source: 'auto' | 'manual'; // D2a: where the request came in (watchlist/bot vs operator/friend)
	progress?: number; // 0..1 while downloading
	plexUrl?: string;
	since?: string;
	gatedArrId?: number; // set when this is a locally-gated arr item held for approval
	gatedService?: 'sonarr' | 'radarr'; // which arr holds it (for the release route)
	sizeText?: string; // "5 seasons · 60 episodes" — the storage stakes on the approval card
}

export interface RequestsResponse {
	generatedAt: string;
	ok: boolean; // false = the request list upstream was unreachable/bad — NOT "zero requests"
	counts: Record<string, number>;
	requests: RequestItem[];
}

// Jellyseerr enums: request.status 1=PENDING 2=APPROVED 3=DECLINED;
// media.status 1=UNKNOWN 2=PENDING 3=PROCESSING 4=PARTIALLY_AVAILABLE 5=AVAILABLE
function deriveState(
	reqStatus: number | undefined,
	mediaStatus: number | undefined,
	releaseInFuture: boolean,
	hasActiveDownload: boolean,
	autoApproved: boolean
): { state: ReqState; label: string } {
	// Awaiting the operator's approval — say so plainly, and flag auto-approved items so an
	// item that skipped the operator never reads as something they sanctioned.
	if (reqStatus === 1) return { state: 'needs_approval', label: 'Needs your approval' };
	if (reqStatus === 3) return { state: 'declined', label: 'Declined' };
	if (mediaStatus === 5) return { state: 'available', label: 'Ready to watch' };
	if (mediaStatus === 4) return { state: 'partial', label: 'Partly available' };
	if (releaseInFuture)
		return { state: 'awaiting_release', label: 'Not out yet · grabs on release' };
	// Approved (by the operator or auto) but nothing has arrived yet. Only say "Downloading" when a
	// download is genuinely in flight; otherwise it's still being searched for — never claim it's
	// "on its way" when nothing is actually moving.
	const approvedNote = autoApproved ? ' · auto-approved' : '';
	if (hasActiveDownload) return { state: 'downloading', label: `Downloading${approvedNote}` };
	if (mediaStatus === 3)
		return { state: 'processing', label: `Searching for a release${approvedNote}` };
	return { state: 'processing', label: `Approved · setting up${approvedNote}` };
}

// downloadStatus is an array of in-flight downloads (4k-aware field passed in); coarse progress
function downloadProgress(ds: unknown): number | undefined {
	if (!Array.isArray(ds) || !ds.length) return undefined;
	let size = 0;
	let left = 0;
	for (const d of ds) {
		size += num(get(d, 'size')) ?? 0;
		left += num(get(d, 'sizeLeft')) ?? 0;
	}
	if (size <= 0) return undefined;
	return Math.max(0, Math.min(1, (size - left) / size));
}

async function enrich(
	kind: 'movie' | 'tv',
	tmdbId: number
): Promise<{ title: string; year?: number; poster?: string; releaseDate?: string }> {
	const r = await callUpstream('jellyseerr', `/api/v1/${kind}/${tmdbId}`);
	if (!r.ok) return { title: `#${tmdbId}` };
	const releaseDate = str(get(r.json, 'releaseDate')) ?? str(get(r.json, 'firstAirDate'));
	return {
		title: str(get(r.json, 'title')) ?? str(get(r.json, 'name')) ?? `#${tmdbId}`,
		year: yearOf(releaseDate),
		poster: tmdbPoster(get(r.json, 'posterPath')),
		releaseDate
	};
}

export async function getRequests(opts: {
	filter?: string;
	take?: number;
}): Promise<RequestsResponse> {
	const filter = opts.filter ?? 'all';
	const take = Math.min(Math.max(opts.take ?? 20, 1), 50);
	const generatedAt = new Date().toISOString();

	const [listR, countR] = await Promise.allSettled([
		callUpstream('jellyseerr', '/api/v1/request', {
			query: { take: String(take), filter, sort: 'added' }
		}),
		callUpstream('jellyseerr', '/api/v1/request/count')
	]);

	const counts =
		countR.status === 'fulfilled' && countR.value.ok && countR.value.json
			? (countR.value.json as Record<string, number>)
			: {};

	// locally-gated items are held in Sonarr/Radarr, not Jellyseerr — show them even if Jellyseerr is down
	const gated = (
		await Promise.all([
			listGatedSeries().catch(() => [] as RequestItem[]),
			listGatedMovies().catch(() => [] as RequestItem[])
		])
	).flat();

	const results =
		listR.status === 'fulfilled' && listR.value.ok ? get(listR.value.json, 'results') : undefined;
	// ok:false means the list upstream was unreachable/bad — distinct from a genuine empty list
	if (!Array.isArray(results)) return { generatedAt, ok: false, counts, requests: gated };

	const today = new Date().toISOString().slice(0, 10);

	// dedupe enrichment by tmdbId so N requests for the same title aren't N upstream calls
	const enrichCache = new Map<string, ReturnType<typeof enrich>>();
	const enrichOnce = (kind: 'movie' | 'tv', tmdbId: number) => {
		const k = `${kind}:${tmdbId}`;
		let p = enrichCache.get(k);
		if (!p) {
			p = enrich(kind, tmdbId);
			enrichCache.set(k, p);
		}
		return p;
	};

	const requests = await Promise.all(
		results.map(async (x): Promise<RequestItem> => {
			const media = get(x, 'media');
			const is4k = get(x, 'is4k') === true; // read the 4k track when the request is for 4k
			const tmdbId = num(get(media, 'tmdbId'));
			const kind: 'movie' | 'tv' = str(get(media, 'mediaType')) === 'tv' ? 'tv' : 'movie';
			const meta = tmdbId ? await enrichOnce(kind, tmdbId) : { title: 'Unknown title' };

			const mediaStatus = num(get(media, is4k ? 'status4k' : 'status'));
			const releaseInFuture = !!meta.releaseDate && meta.releaseDate.slice(0, 10) > today;
			const dp = downloadProgress(get(media, is4k ? 'downloadStatus4k' : 'downloadStatus'));
			const autoApproved = get(x, 'isAutoRequest') === true;
			const { state, label } = deriveState(
				num(get(x, 'status')),
				mediaStatus,
				releaseInFuture,
				dp !== undefined,
				autoApproved
			);

			return {
				id: num(get(x, 'id')) ?? 0,
				requestedBy: str(get(get(x, 'requestedBy'), 'displayName')) ?? 'Someone',
				kind,
				tmdbId: tmdbId ?? 0,
				...meta,
				state,
				stateLabel: label,
				source: autoApproved ? 'auto' : 'manual',
				progress:
					state === 'downloading'
						? downloadProgress(get(media, is4k ? 'downloadStatus4k' : 'downloadStatus'))
						: undefined,
				plexUrl: str(get(media, is4k ? 'mediaUrl4k' : 'mediaUrl')) ?? undefined,
				since: str(get(x, 'createdAt'))
			};
		})
	);

	// gated approvals lead — they're the ones needing the operator's attention
	return { generatedAt, ok: true, counts, requests: [...gated, ...requests] };
}

// ── actions ──────────────────────────────────────────────────────────────────

export async function actOnRequest(
	id: number,
	action: 'approve' | 'decline'
): Promise<{ ok: boolean; id: number; status?: number; error?: string }> {
	const r = await callUpstream('jellyseerr', `/api/v1/request/${id}/${action}`, { method: 'POST' });
	if (!r.ok) return { ok: false, id, error: r.error ?? `${action}_failed`, status: r.status };
	return { ok: true, id, status: num(get(r.json, 'status')) };
}
