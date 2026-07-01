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

export interface DiscoverCard {
	kind: 'movie' | 'tv';
	tmdbId: number;
	title: string;
	year?: number;
	poster?: string;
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
	const status = num(get(get(r, 'mediaInfo'), 'status'));
	return {
		kind: mt,
		tmdbId: id,
		title: str(get(r, 'title')) ?? str(get(r, 'name')) ?? `#${id}`,
		year: yearOf(get(r, 'releaseDate')) ?? yearOf(get(r, 'firstAirDate')),
		poster: posterPath ? `${TMDB}${posterPath}` : undefined,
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

export async function getDiscover(): Promise<{ sections: DiscoverSection[] }> {
	const [trending, movies, tv] = await Promise.all([
		fetchDiscover('/api/v1/discover/trending?page=1'),
		fetchDiscover('/api/v1/discover/movies?page=1'),
		fetchDiscover('/api/v1/discover/tv?page=1')
	]);
	const sections: DiscoverSection[] = [];
	if (trending.length) sections.push({ id: 'trending', title: 'Trending', items: trending });
	if (movies.length)
		sections.push({ id: 'popular-movies', title: 'Popular Movies', items: movies });
	if (tv.length) sections.push({ id: 'popular-tv', title: 'Popular TV', items: tv });
	return { sections };
}
