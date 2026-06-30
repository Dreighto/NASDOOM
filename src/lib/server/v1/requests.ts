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

const TMDB_IMG = 'https://image.tmdb.org/t/p/w500';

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
	releaseInFuture: boolean
): { state: ReqState; label: string } {
	if (reqStatus === 1) return { state: 'needs_approval', label: 'Needs your approval' };
	if (reqStatus === 3) return { state: 'declined', label: 'Declined' };
	if (mediaStatus === 5) return { state: 'available', label: 'Ready to watch' };
	if (mediaStatus === 4) return { state: 'partial', label: 'Partly available' };
	// approved but not yet available — split the two flagship concierge cases (D2a): a title
	// that isn't out yet auto-grabs on release; otherwise it's actively being fetched.
	if (releaseInFuture)
		return { state: 'awaiting_release', label: 'Not out yet — grabs on release' };
	if (mediaStatus === 3) return { state: 'downloading', label: 'On its way' };
	return { state: 'processing', label: 'Being set up' };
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

	const results =
		listR.status === 'fulfilled' && listR.value.ok ? get(listR.value.json, 'results') : undefined;
	// ok:false means the list upstream was unreachable/bad — distinct from a genuine empty list
	if (!Array.isArray(results)) return { generatedAt, ok: false, counts, requests: [] };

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
			const { state, label } = deriveState(num(get(x, 'status')), mediaStatus, releaseInFuture);

			return {
				id: num(get(x, 'id')) ?? 0,
				requestedBy: str(get(get(x, 'requestedBy'), 'displayName')) ?? 'Someone',
				kind,
				tmdbId: tmdbId ?? 0,
				...meta,
				state,
				stateLabel: label,
				source: get(x, 'isAutoRequest') === true ? 'auto' : 'manual',
				progress:
					state === 'downloading'
						? downloadProgress(get(media, is4k ? 'downloadStatus4k' : 'downloadStatus'))
						: undefined,
				plexUrl: str(get(media, is4k ? 'mediaUrl4k' : 'mediaUrl')) ?? undefined,
				since: str(get(x, 'createdAt'))
			};
		})
	);

	return { generatedAt, ok: true, counts, requests };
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
