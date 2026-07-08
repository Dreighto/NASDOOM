// NASDOOM BFF — DISCOVER: "catches your eye" content to add, for the Home dashboard.
//
// Trending + popular movies/TV from Jellyseerr (TMDB-backed). Cards carry (kind, tmdbId) so the app
// opens the same TitleDetail/add flow (with the quality-profile picker) as OMNI.

import { callUpstream } from './upstream';
import { get, numOrUndef as num, str } from './_util';

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const TMDB = 'https://image.tmdb.org/t/p/w500';
const TMDB_BD = 'https://image.tmdb.org/t/p/w780';

export interface DiscoverCard {
	kind: 'movie' | 'tv';
	tmdbId: number;
	title: string;
	year?: number;
	poster?: string;
	backdrop?: string;
	overview?: string;
	inLibrary: boolean;
	managed: boolean; // requested/monitored but not yet downloaded — Jellyseerr status pending(2)/processing(3)
}
export interface DiscoverSection {
	id: string;
	title: string;
	items: DiscoverCard[];
}

function yearOf(v: unknown): number | undefined {
	const s = str(v);
	const y = s && s.length >= 4 ? num(s.slice(0, 4)) : undefined;
	return y && y > 1900 ? y : undefined;
}

function toCard(r: unknown): DiscoverCard | null {
	const mt = str(get(r, 'mediaType'));
	if (mt !== 'movie' && mt !== 'tv') return null; // skip people
	const id = num(get(r, 'id'));
	if (!id) return null;
	const posterPath = str(get(r, 'posterPath'));
	const backdropPath = str(get(r, 'backdropPath'));
	const status = num(get(get(r, 'mediaInfo'), 'status'));
	return {
		kind: mt,
		tmdbId: id,
		title: str(get(r, 'title')) ?? str(get(r, 'name')) ?? `#${id}`,
		year: yearOf(get(r, 'releaseDate')) ?? yearOf(get(r, 'firstAirDate')),
		poster: posterPath ? `${TMDB}${posterPath}` : undefined,
		backdrop: backdropPath ? `${TMDB_BD}${backdropPath}` : undefined,
		overview: str(get(r, 'overview')) || undefined,
		inLibrary: status === 4 || status === 5, // partially/fully available
		managed: status === 2 || status === 3 // pending/processing — requested, not downloaded yet
	};
}

// Jellyseerr's own mediaInfo.status is a CACHE of its periodic library scan — it can lag well
// behind reality (a file grabbed minutes ago reads as "not in library" until Jellyseerr's next
// scan catches up). Radarr/Sonarr know the instant a file lands, so overlay their hasFile/managed
// state on top of Jellyseerr's status rather than trusting Jellyseerr alone — same shape as OMNI's
// reconciliation (omni.ts), applied here to Discover/Related, which previously had none at all.
interface ArrPresence {
	movieHasFile: Set<number>;
	movieManaged: Set<number>;
	tvHasFile: Set<number>;
	tvManaged: Set<number>;
}
let arrPresenceCache: { data: ArrPresence; ts: number } | null = null;
const ARR_PRESENCE_TTL = 2 * 60_000; // shorter than DISCOVER_TTL — this is the freshness gap being fixed

async function getArrPresence(): Promise<ArrPresence> {
	if (arrPresenceCache && Date.now() - arrPresenceCache.ts < ARR_PRESENCE_TTL)
		return arrPresenceCache.data;
	const [movies, series] = await Promise.all([
		callUpstream('radarr', '/api/v3/movie'),
		callUpstream('sonarr', '/api/v3/series')
	]);
	const data: ArrPresence = {
		movieHasFile: new Set(),
		movieManaged: new Set(),
		tvHasFile: new Set(),
		tvManaged: new Set()
	};
	if (movies.ok && Array.isArray(movies.json)) {
		for (const m of movies.json as unknown[]) {
			const tmdb = num(get(m, 'tmdbId'));
			if (!tmdb) continue;
			data.movieManaged.add(tmdb);
			if (get(m, 'hasFile') === true) data.movieHasFile.add(tmdb);
		}
	}
	if (series.ok && Array.isArray(series.json)) {
		for (const s of series.json as unknown[]) {
			const tmdb = num(get(s, 'tmdbId'));
			if (!tmdb) continue;
			data.tvManaged.add(tmdb);
			const fileCount = num(get(get(s, 'statistics'), 'episodeFileCount')) ?? 0;
			if (fileCount > 0) data.tvHasFile.add(tmdb);
		}
	}
	arrPresenceCache = { data, ts: Date.now() };
	return data;
}

interface PresenceCard {
	kind: 'movie' | 'tv';
	tmdbId: number;
	inLibrary: boolean;
	managed: boolean;
}

async function overlayArrPresence<T extends PresenceCard>(cards: T[]): Promise<T[]> {
	if (!cards.length) return cards;
	const presence = await getArrPresence();
	for (const c of cards) {
		const hasFile =
			c.kind === 'movie' ? presence.movieHasFile.has(c.tmdbId) : presence.tvHasFile.has(c.tmdbId);
		const managedInArr =
			c.kind === 'movie' ? presence.movieManaged.has(c.tmdbId) : presence.tvManaged.has(c.tmdbId);
		if (hasFile) c.inLibrary = true;
		if (managedInArr) c.managed = c.managed || !c.inLibrary;
	}
	return cards;
}

async function fetchDiscover(path: string): Promise<DiscoverCard[]> {
	const r = await callUpstream('jellyseerr', path, { timeoutMs: 6000 });
	if (!r.ok) return [];
	const cards = arr(get(r.json, 'results'))
		.map(toCard)
		.filter((c): c is DiscoverCard => c !== null)
		.slice(0, 20);
	return overlayArrPresence(cards);
}

// config-driven rails — add a row here, no per-section backend code.
const DISCOVER_SECTIONS: { id: string; title: string; path: string }[] = [
	{ id: 'trending', title: 'Trending this week', path: '/api/v1/discover/trending?page=1' },
	{ id: 'popular-movies', title: 'Popular movies', path: '/api/v1/discover/movies?page=1' },
	{ id: 'popular-tv', title: 'Popular TV', path: '/api/v1/discover/tv?page=1' },
	{ id: 'upcoming', title: 'Coming soon', path: '/api/v1/discover/movies/upcoming?page=1' }
];

const discoverCache = new Map<string, { data: unknown; ts: number }>();
const DISCOVER_TTL = 5 * 60_000;
async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
	const hit = discoverCache.get(key);
	if (hit && Date.now() - hit.ts < DISCOVER_TTL) return hit.data as T;
	const data = await fn();
	discoverCache.set(key, { data, ts: Date.now() });
	if (discoverCache.size > 100) discoverCache.delete([...discoverCache.keys()][0]);
	return data;
}

export async function getDiscover(): Promise<{ sections: DiscoverSection[] }> {
	return cached('home-rails', async () => {
		const results = await Promise.all(DISCOVER_SECTIONS.map((s) => fetchDiscover(s.path)));
		const sections: DiscoverSection[] = [];
		DISCOVER_SECTIONS.forEach((s, i) => {
			if (results[i].length) sections.push({ id: s.id, title: s.title, items: results[i] });
		});
		return { sections };
	});
}

export interface DiscoverGenre {
	id: number;
	name: string;
	backdrop?: string;
}
/** Image-backed genre tiles (Jellyseerr genreslider) — glossy genre art, zero image sourcing. */
export async function getGenres(kind: 'movie' | 'tv'): Promise<DiscoverGenre[]> {
	return cached(`genres:${kind}`, async () => {
		const r = await callUpstream('jellyseerr', `/api/v1/discover/genreslider/${kind}`, {
			timeoutMs: 6000
		});
		if (!r.ok || !Array.isArray(r.json)) return [];
		// Blockbusters span many genres, so genreslider hands back the same hero backdrop for
		// Action/Adventure/Comedy/etc. Walk each genre's backdrop list and claim the first one no
		// earlier genre took, so every tile is visually distinct.
		const used = new Set<string>();
		return (r.json as unknown[])
			.map((g): DiscoverGenre | null => {
				const id = num(get(g, 'id'));
				const name = str(get(g, 'name'));
				if (!id || !name) return null;
				const backdrops = arr(get(g, 'backdrops')).map(str).filter(Boolean) as string[];
				const bd = backdrops.find((b) => !used.has(b)) ?? backdrops[0];
				if (bd) used.add(bd);
				return { id, name, backdrop: bd ? `${TMDB_BD}${bd}` : undefined };
			})
			.filter((g): g is DiscoverGenre => g !== null);
	});
}

export interface BrowsePage {
	items: DiscoverCard[];
	page: number;
	totalPages: number;
}
/** Infinite-paging genre/browse grid — combines genre + sort. */
export async function browse(
	kind: 'movie' | 'tv',
	opts: { genre?: number; sortBy?: string; page?: number }
): Promise<BrowsePage> {
	const page = Math.max(1, opts.page ?? 1);
	const params = new URLSearchParams({ page: String(page) });
	if (opts.genre) params.set('genre', String(opts.genre));
	if (opts.sortBy) params.set('sortBy', opts.sortBy);
	const r = await callUpstream('jellyseerr', `/api/v1/discover/${kind}s?${params}`, {
		timeoutMs: 6000
	});
	if (!r.ok) return { items: [], page, totalPages: 0 };
	const items = await overlayArrPresence(
		arr(get(r.json, 'results'))
			.map(toCard)
			.filter((c): c is DiscoverCard => c !== null)
	);
	return {
		items,
		page: num(get(r.json, 'page')) ?? page,
		totalPages: num(get(r.json, 'totalPages')) ?? 1
	};
}

/** Paginated trending (uncapped) — "browse trending beyond the handful". */
export async function getTrending(page = 1): Promise<BrowsePage> {
	const p = Math.max(1, page);
	const r = await callUpstream('jellyseerr', `/api/v1/discover/trending?page=${p}`, {
		timeoutMs: 6000
	});
	if (!r.ok) return { items: [], page: p, totalPages: 0 };
	const items = await overlayArrPresence(
		arr(get(r.json, 'results'))
			.map(toCard)
			.filter((c): c is DiscoverCard => c !== null)
	);
	return {
		items,
		page: num(get(r.json, 'page')) ?? p,
		totalPages: num(get(r.json, 'totalPages')) ?? 1
	};
}

/** Real Radarr/Sonarr presence overlay — exported so title.ts's related-titles rail (same
 * Jellyseerr-status-only staleness) can share the one cached lookup instead of duplicating it. */
export { overlayArrPresence };
