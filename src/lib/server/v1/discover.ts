// NASDOOM BFF — DISCOVER: "catches your eye" content to add, for the Home dashboard.
//
// Trending + popular movies/TV from Jellyseerr (TMDB-backed). Cards carry (kind, tmdbId) so the app
// opens the same TitleDetail/add flow (with the quality-profile picker) as OMNI.

import { callUpstream } from './upstream';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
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
		inLibrary: status === 4 || status === 5 // partially/fully available
	};
}

async function fetchDiscover(path: string): Promise<DiscoverCard[]> {
	const r = await callUpstream('jellyseerr', path, { timeoutMs: 6000 });
	if (!r.ok) return [];
	return arr(get(r.json, 'results'))
		.map(toCard)
		.filter((c): c is DiscoverCard => c !== null)
		.slice(0, 20);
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
	const items = arr(get(r.json, 'results'))
		.map(toCard)
		.filter((c): c is DiscoverCard => c !== null);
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
	const items = arr(get(r.json, 'results'))
		.map(toCard)
		.filter((c): c is DiscoverCard => c !== null);
	return {
		items,
		page: num(get(r.json, 'page')) ?? p,
		totalPages: num(get(r.json, 'totalPages')) ?? 1
	};
}
