// NASDOOM BFF — OMNI cross-source search (the marquee surface).
//
// ONE reconciled search → unified Titles keyed `tmdb:{kind}:{id}`, each carrying three
// ORTHOGONAL presence booleans (inLibrary × managed × acquirable). The keystone (C8): the
// same title found in Plex AND Radarr AND Prowlarr appears ONCE with all flags set, never
// three times.
//
// v1 reconciliation (grounded by the research pass, 2026-06-29):
//   • Jellyseerr search is the SPINE — it natively returns TMDB-keyed results, and its
//     `mediaInfo` already reconciles Plex availability (status + ratingKey), so `inLibrary`
//     comes free with NO Plex guid-map cache.
//   • Radarr/Sonarr `/lookup` OVERLAY the authoritative `managed` flag — id>0 (NOT `monitored`,
//     which lookup defaults to true even for unmanaged titles).
//   • `acquirable` is left null here and resolved lazily by the Releases lens — Prowlarr
//     releases carry no tmdb id (always 0), so merging them per-release would explode one
//     Title into ~100 rows and fight the keystone.
// tmdb id 0 (obscure Sonarr hits) falls back to a tvdb-keyed id so the series isn't dropped.

import { callUpstream } from './upstream';

type TitleKind = 'movie' | 'tv';
type Badge = 'in_library' | 'managed' | 'discover';

interface Presence {
	inLibrary: boolean;
	managed: boolean;
	acquirable: boolean | null; // null = not yet resolved (lazy, via the Releases lens)
}

export interface OmniTitle {
	key: string; // tmdb:{kind}:{id}, or tvdb:tv:{id} when a series lacks a tmdb id
	kind: TitleKind;
	title: string;
	year?: number;
	overview?: string;
	poster?: string;
	ids: { tmdb?: number; tvdb?: number; imdb?: string };
	presence: Presence;
	badge: Badge;
	plex?: { ratingKey: string };
	radarr?: { id: number; hasFile: boolean; qualityProfileId: number };
	sonarr?: { id: number; tvdbId?: number };
	score: number;
}

export interface OmniResponse {
	generatedAt: string;
	query: string;
	titles: OmniTitle[];
	sources: { id: string; ok: boolean }[];
}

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
const arrPoster = (images: unknown): string | undefined => {
	if (!Array.isArray(images)) return undefined;
	const poster = images.find((im) => str(get(im, 'coverType')) === 'poster');
	return str(get(poster, 'remoteUrl'));
};

const norm = (s: string): string =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9 ]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
// how well a title matches the query string — keeps exact matches above fuzzy junk
const titleMatch = (q: string, title: string): number => {
	const nq = norm(q);
	const nt = norm(title);
	if (!nq || !nt) return 0;
	if (nt === nq) return 30;
	if (nt.startsWith(nq)) return 16;
	if (nt.includes(nq)) return 8;
	return 0;
};

// 60s result cache — typing-refinement and back-and-forth searches hit the same queries repeatedly;
// serving warm results makes the search feel instant and shields the slow arr lookups.
const omniCache = new Map<string, { resp: OmniResponse; ts: number }>();
const OMNI_CACHE_MS = 60_000;

export async function getOmni(query: string): Promise<OmniResponse> {
	const q = query.trim();
	const generatedAt = new Date().toISOString();
	if (!q) return { generatedAt, query: q, titles: [], sources: [] };

	const cached = omniCache.get(q.toLowerCase());
	if (cached && Date.now() - cached.ts < OMNI_CACHE_MS) return cached.resp;

	const [js, radarr, sonarr] = await Promise.allSettled([
		// Jellyseerr's validator rejects '+' for space (what URLSearchParams emits) and demands
		// %20, so pre-encode the query into the path rather than via init.query.
		callUpstream('jellyseerr', `/api/v1/search?query=${encodeURIComponent(q)}&page=1`),
		// the arr lookups hit external metadata services (Sonarr's often takes >1s) — cap them so
		// they enrich when fast but never hold the search hostage; presence degrades gracefully.
		callUpstream('radarr', '/api/v3/movie/lookup', { query: { term: q }, timeoutMs: 1200 }),
		callUpstream('sonarr', '/api/v3/series/lookup', { query: { term: q }, timeoutMs: 1200 })
	]);

	const titles = new Map<string, OmniTitle>();
	const jsOrder = new Map<string, number>(); // Jellyseerr's TMDB relevance order, for tie-breaks
	const byTvdb = new Map<number, string>(); // tvdbId → Title key, so a Sonarr row with tmdbId 0 merges onto the spine row
	const upsert = (key: string, kind: TitleKind, seed: Partial<OmniTitle>): OmniTitle => {
		let t = titles.get(key);
		if (!t) {
			t = {
				key,
				kind,
				title: seed.title ?? '',
				ids: {},
				presence: { inLibrary: false, managed: false, acquirable: null },
				badge: 'discover',
				score: 0
			};
			titles.set(key, t);
		}
		// first non-empty value wins for display fields
		if (!t.title && seed.title) t.title = seed.title;
		if (t.year == null && seed.year != null) t.year = seed.year;
		if (!t.overview && seed.overview) t.overview = seed.overview;
		if (!t.poster && seed.poster) t.poster = seed.poster;
		return t;
	};

	// 1. Jellyseerr spine — tmdb identity + inLibrary (+ Plex ratingKey, tvdb/imdb for joins)
	const jsOk = js.status === 'fulfilled' && js.value.ok;
	if (jsOk && js.status === 'fulfilled') {
		const results = get(js.value.json, 'results');
		if (Array.isArray(results)) {
			for (const r of results) {
				const mt = str(get(r, 'mediaType'));
				if (mt !== 'movie' && mt !== 'tv') continue; // drop person
				const id = num(get(r, 'id'));
				if (!id) continue;
				const kind: TitleKind = mt === 'tv' ? 'tv' : 'movie';
				const t = upsert(`tmdb:${kind}:${id}`, kind, {
					title: str(get(r, 'title')) ?? str(get(r, 'name')) ?? '',
					year: yearOf(get(r, 'releaseDate')) ?? yearOf(get(r, 'firstAirDate')),
					overview: str(get(r, 'overview')),
					poster: tmdbPoster(get(r, 'posterPath'))
				});
				t.ids.tmdb = id;
				if (!jsOrder.has(t.key)) jsOrder.set(t.key, jsOrder.size);
				const mi = get(r, 'mediaInfo');
				if (mi) {
					const status = num(get(mi, 'status'));
					if (status === 4 || status === 5) t.presence.inLibrary = true;
					const rk = str(get(mi, 'ratingKey'));
					if (rk) t.plex = { ratingKey: rk };
					const tvdb = num(get(mi, 'tvdbId'));
					if (tvdb) {
						t.ids.tvdb = tvdb;
						byTvdb.set(tvdb, t.key); // index so a tmdb-less Sonarr row merges here
					}
					const imdb = str(get(mi, 'imdbId'));
					if (imdb) t.ids.imdb = imdb;
				}
			}
		}
	}

	// 2. Radarr overlay — managed(id>0) on movies
	const raOk = radarr.status === 'fulfilled' && radarr.value.ok;
	if (raOk && radarr.status === 'fulfilled' && Array.isArray(radarr.value.json)) {
		for (const r of (radarr.value.json as unknown[]).slice(0, 30)) {
			const tmdb = num(get(r, 'tmdbId'));
			if (!tmdb) continue;
			const t = upsert(`tmdb:movie:${tmdb}`, 'movie', {
				title: str(get(r, 'title')) ?? '',
				year: num(get(r, 'year')),
				overview: str(get(r, 'overview')),
				poster: arrPoster(get(r, 'images'))
			});
			t.ids.tmdb = tmdb;
			const imdb = str(get(r, 'imdbId'));
			if (imdb) t.ids.imdb ??= imdb;
			const id = num(get(r, 'id'));
			if (id) {
				t.presence.managed = true;
				t.radarr = {
					id,
					hasFile: !!get(r, 'movieFile') || (num(get(r, 'movieFileId')) ?? 0) > 0,
					qualityProfileId: num(get(r, 'qualityProfileId')) ?? 0
				};
			}
		}
	}

	// 3. Sonarr overlay — managed(id>0) on tv. tmdbId is often 0 for TVDB-native series (anime):
	// merge onto an existing spine row by tvdbId before falling back to a tvdb-keyed row, else
	// the owned show splits into two cards (one inLibrary, one managed) — breaks the keystone.
	const soOk = sonarr.status === 'fulfilled' && sonarr.value.ok;
	if (soOk && sonarr.status === 'fulfilled' && Array.isArray(sonarr.value.json)) {
		for (const r of (sonarr.value.json as unknown[]).slice(0, 30)) {
			const tmdb = num(get(r, 'tmdbId'));
			const tvdb = num(get(r, 'tvdbId'));
			const key = tmdb ? `tmdb:tv:${tmdb}` : tvdb ? (byTvdb.get(tvdb) ?? `tvdb:tv:${tvdb}`) : null;
			if (!key) continue;
			if (tvdb && !byTvdb.has(tvdb)) byTvdb.set(tvdb, key);
			const t = upsert(key, 'tv', {
				title: str(get(r, 'title')) ?? '',
				year: num(get(r, 'year')),
				overview: str(get(r, 'overview')),
				poster: arrPoster(get(r, 'images'))
			});
			if (tmdb) t.ids.tmdb = tmdb;
			if (tvdb) t.ids.tvdb ??= tvdb;
			const id = num(get(r, 'id'));
			if (id) {
				t.presence.managed = true;
				t.sonarr = { id, tvdbId: tvdb };
			}
		}
	}

	// badge + score + rank: owned first, then managed, then discovery; ties to richer/newer
	const list = [...titles.values()];
	for (const t of list) {
		t.badge = t.presence.inLibrary ? 'in_library' : t.presence.managed ? 'managed' : 'discover';
		const rank = jsOrder.get(t.key);
		t.score =
			(t.presence.inLibrary ? 100 : 0) +
			(t.presence.managed ? 50 : 0) +
			titleMatch(q, t.title) + // exact/prefix match beats fuzzy junk
			(rank != null ? Math.max(0, 20 - rank) : 0) + // preserve TMDB relevance order
			(t.poster ? 2 : 0);
	}
	list.sort((a, b) => b.score - a.score || (b.year ?? 0) - (a.year ?? 0));

	const resp: OmniResponse = {
		generatedAt,
		query: q,
		titles: list.slice(0, 40),
		sources: [
			{ id: 'jellyseerr', ok: jsOk },
			{ id: 'radarr', ok: raOk },
			{ id: 'sonarr', ok: soOk }
		]
	};
	// cache only fully-healthy responses (a degraded arr shouldn't stick for 60s)
	if (jsOk && raOk && soOk) {
		omniCache.set(q.toLowerCase(), { resp, ts: Date.now() });
		if (omniCache.size > 200) {
			const oldest = [...omniCache.entries()].sort((a, b) => a[1].ts - b[1].ts)[0];
			if (oldest) omniCache.delete(oldest[0]);
		}
	}
	return resp;
}
