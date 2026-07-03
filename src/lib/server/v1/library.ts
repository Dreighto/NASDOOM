// NASDOOM BFF — LIBRARY browse (GET /v1/library). The "view my whole library" surface, arr-first:
//   movie → Radarr /api/v3/movie
//   tv    → Sonarr /api/v3/series where seriesType != 'anime'
//   anime → Sonarr /api/v3/series where seriesType == 'anime'
// Returns the fork-grade state the grid needs (monitored / hasFile / size / added), sorted + filtered
// + paged server-side so the 120Hz LazyVGrid lazy-loads instead of decoding the whole library at once.

import { callUpstream } from './upstream';
import type { ServiceId } from './types';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

const arrPoster = (images: unknown): string | undefined => {
	if (!Array.isArray(images)) return undefined;
	const poster = images.find((im) => str(get(im, 'coverType')) === 'poster');
	return str(get(poster, 'remoteUrl')) ?? str(get(poster, 'url'));
};

export type LibraryKind = 'movie' | 'tv' | 'anime';
export type LibrarySort = 'title' | 'added' | 'size' | 'monitored';

export interface LibraryItem {
	tmdbId?: number;
	kind: 'movie' | 'tv';
	title: string;
	year?: number;
	poster?: string;
	monitored: boolean;
	hasFile: boolean;
	qualityProfileId?: number;
	sizeOnDisk: number;
	added?: string;
}

export interface LibraryPage {
	items: LibraryItem[];
	total: number;
}

function movieToItem(m: unknown): LibraryItem {
	return {
		tmdbId: num(get(m, 'tmdbId')),
		kind: 'movie',
		title: str(get(m, 'title')) ?? '',
		year: num(get(m, 'year')),
		poster: arrPoster(get(m, 'images')),
		monitored: get(m, 'monitored') === true,
		hasFile: get(m, 'hasFile') === true,
		qualityProfileId: num(get(m, 'qualityProfileId')),
		sizeOnDisk: num(get(m, 'sizeOnDisk')) ?? 0,
		added: str(get(m, 'added'))
	};
}

function seriesToItem(s: unknown): LibraryItem {
	const stats = get(s, 'statistics');
	return {
		tmdbId: num(get(s, 'tmdbId')),
		kind: 'tv',
		title: str(get(s, 'title')) ?? '',
		year: num(get(s, 'year')),
		poster: arrPoster(get(s, 'images')),
		monitored: get(s, 'monitored') === true,
		hasFile: (num(get(stats, 'episodeFileCount')) ?? 0) > 0,
		qualityProfileId: num(get(s, 'qualityProfileId')),
		sizeOnDisk: num(get(stats, 'sizeOnDisk')) ?? 0,
		added: str(get(s, 'added'))
	};
}

export interface LibraryQuery {
	kind: LibraryKind;
	sort?: LibrarySort;
	desc?: boolean;
	monitoredOnly?: boolean;
	missingOnly?: boolean;
	q?: string;
	start?: number;
	size?: number;
}

export async function getLibrary(query: LibraryQuery): Promise<LibraryPage> {
	const { kind } = query;
	const service: ServiceId = kind === 'movie' ? 'radarr' : 'sonarr';
	const path = kind === 'movie' ? '/api/v3/movie' : '/api/v3/series';
	const r = await callUpstream(service, path);
	if (!r.ok || !Array.isArray(r.json)) return { items: [], total: 0 };

	// anime vs regular-TV split lives on the Sonarr seriesType field — filter on the RAW record
	// (not a positional index into the mapped array, which breaks if an earlier filter is added).
	let raw = r.json as unknown[];
	if (kind === 'anime') {
		raw = raw.filter((x) => str(get(x, 'seriesType')) === 'anime');
	} else if (kind === 'tv') {
		raw = raw.filter((x) => str(get(x, 'seriesType')) !== 'anime');
	}
	let items: LibraryItem[] = raw.map((x) => (kind === 'movie' ? movieToItem(x) : seriesToItem(x)));

	// filters
	if (query.monitoredOnly) items = items.filter((it) => it.monitored);
	if (query.missingOnly) items = items.filter((it) => !it.hasFile);
	const q = query.q?.trim().toLowerCase();
	if (q) items = items.filter((it) => it.title.toLowerCase().includes(q));

	// sort
	const sort = query.sort ?? 'title';
	const desc = query.desc ?? sort !== 'title'; // title A→Z; added/size/monitored default desc
	items.sort((a, b) => {
		let cmp = 0;
		switch (sort) {
			case 'title':
				cmp = a.title.localeCompare(b.title);
				break;
			case 'added':
				cmp = (a.added ?? '').localeCompare(b.added ?? '');
				break;
			case 'size':
				cmp = a.sizeOnDisk - b.sizeOnDisk;
				break;
			case 'monitored':
				cmp = Number(a.monitored) - Number(b.monitored);
				break;
		}
		return desc ? -cmp : cmp;
	});

	const total = items.length;
	const start = Math.max(0, query.start ?? 0);
	const size = Math.min(200, Math.max(1, query.size ?? 60));
	return { items: items.slice(start, start + size), total };
}
