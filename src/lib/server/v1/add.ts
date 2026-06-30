// NASDOOM BFF — OMNI add/grab action (POST /v1/omni/add).
//
// Adds a Title to Radarr/Sonarr (the design's "Monitor + auto-grab"). The grab flows through
// the arr — NOT Prowlarr (no download client) and NOT SAB directly (bypasses import+rename).
// Research pitfalls honored:
//   • double-add guard: if already in the arr, 409 (don't double-drive) — returns the arrId.
//   • POST /movie|/series returns 201 immediately; the actual indexer search is async. We set
//     addOptions.search* so the arr kicks the search itself; we report searchTriggered, and
//     do NOT treat the 201 as "download done".
//   • rootFolderPath + qualityProfileId are resolved from the arr if not supplied.
// searchNow:false + monitored:false adds an inert catalog entry (used for reversible tests).

import { callUpstream } from './upstream';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

type Service = 'radarr' | 'sonarr';

export interface AddOpts {
	kind: 'movie' | 'tv';
	tmdbId?: number;
	tvdbId?: number;
	qualityProfileId?: number;
	rootFolderPath?: string;
	monitored?: boolean;
	searchNow?: boolean;
}

export interface AddResult {
	ok: boolean;
	key?: string;
	managed?: boolean;
	arrId?: number;
	searchTriggered?: boolean;
	error?: string;
	status?: number;
}

async function firstRootFolder(service: Service): Promise<string | undefined> {
	const r = await callUpstream(service, '/api/v3/rootfolder');
	if (r.ok && Array.isArray(r.json) && r.json.length) return str(get(r.json[0], 'path'));
	return undefined;
}
async function defaultQualityProfile(service: Service): Promise<number | undefined> {
	const r = await callUpstream(service, '/api/v3/qualityprofile');
	if (r.ok && Array.isArray(r.json) && r.json.length) return num(get(r.json[0], 'id'));
	return undefined;
}

export async function addTitle(opts: AddOpts): Promise<AddResult> {
	const service: Service = opts.kind === 'tv' ? 'sonarr' : 'radarr';

	// validate the required id FIRST — a missing id must be a clean 400, never a 500 after
	// burning two upstream calls resolving root folder + profile
	if (opts.kind === 'movie' && !opts.tmdbId)
		return { ok: false, error: 'tmdbId_required', status: 400 };
	if (opts.kind === 'tv' && !opts.tvdbId)
		return { ok: false, error: 'tvdbId_required', status: 400 };

	// double-add guard — never drive a title that's already managed
	if (opts.kind === 'movie' && opts.tmdbId) {
		const ex = await callUpstream('radarr', '/api/v3/movie', {
			query: { tmdbId: String(opts.tmdbId) }
		});
		if (ex.ok && Array.isArray(ex.json) && ex.json.length) {
			return {
				ok: false,
				error: 'already_managed',
				status: 409,
				managed: true,
				arrId: num(get(ex.json[0], 'id'))
			};
		}
	}
	if (opts.kind === 'tv' && opts.tvdbId) {
		const ex = await callUpstream('sonarr', '/api/v3/series', {
			query: { tvdbId: String(opts.tvdbId) }
		});
		if (ex.ok && Array.isArray(ex.json) && ex.json.length) {
			return {
				ok: false,
				error: 'already_managed',
				status: 409,
				managed: true,
				arrId: num(get(ex.json[0], 'id'))
			};
		}
	}

	const rootFolderPath = opts.rootFolderPath ?? (await firstRootFolder(service));
	const qualityProfileId = opts.qualityProfileId ?? (await defaultQualityProfile(service));
	if (!rootFolderPath || !qualityProfileId) {
		return { ok: false, error: 'no_root_folder_or_profile', status: 500 };
	}

	const monitored = opts.monitored ?? true;
	const search = opts.searchNow ?? false; // never auto-grab unless explicitly asked

	// The arr POST needs the FULL object (title/images/titleSlug) — a bare {tmdbId} throws a
	// NullReferenceException in FileNameBuilder. So look the title up, then merge add fields.
	let path: string;
	let lookupPath: string;
	let term: string;
	if (opts.kind === 'movie') {
		if (!opts.tmdbId) return { ok: false, error: 'tmdbId_required', status: 400 };
		path = '/api/v3/movie';
		lookupPath = '/api/v3/movie/lookup';
		term = `tmdb:${opts.tmdbId}`;
	} else {
		if (!opts.tvdbId) return { ok: false, error: 'tvdbId_required', status: 400 };
		path = '/api/v3/series';
		lookupPath = '/api/v3/series/lookup';
		term = `tvdb:${opts.tvdbId}`;
	}

	const lr = await callUpstream(service, lookupPath, { query: { term } });
	if (!lr.ok || !Array.isArray(lr.json) || !lr.json.length) {
		return { ok: false, error: 'lookup_failed', status: 502 };
	}
	const body: Record<string, unknown> = {
		...(lr.json[0] as Record<string, unknown>),
		qualityProfileId,
		rootFolderPath,
		monitored,
		...(opts.kind === 'movie'
			? { minimumAvailability: 'released', addOptions: { searchForMovie: search } }
			: { seasonFolder: true, addOptions: { searchForMissingEpisodes: search, monitor: 'all' } })
	};

	const r = await callUpstream(service, path, { method: 'POST', body });
	if (!r.ok) return { ok: false, error: r.error ?? 'add_failed', status: r.status };
	// key must reconcile with the OMNI Title key: movie→tmdb:movie, tv→tmdb:tv (or tvdb:tv fallback)
	const key =
		opts.kind === 'movie'
			? `tmdb:movie:${opts.tmdbId}`
			: opts.tmdbId
				? `tmdb:tv:${opts.tmdbId}`
				: `tvdb:tv:${opts.tvdbId}`;
	return {
		ok: true,
		key,
		managed: true,
		arrId: num(get(r.json, 'id')),
		searchTriggered: search // the 201 is NOT "download done" — the arr searches async
	};
}
