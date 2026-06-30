// NASDOOM BFF — OMNI Releases lens (resolves `acquirable`).
//
// Prowlarr is the acquirable RESOLVER, never a row originator (research-omni-search): its
// releases carry NO tmdb id (always 0) and full-text search is heavily polluted, so we
// search by the title's name then keep only releases that match the Title's KNOWN ids —
// release.imdbId == title.imdb (movies) or release.tvdbId == title.tvdb (TV). A guarded
// fuzzy fallback (normalized-title contains the query) is tagged matchedBy='fuzzy' so the
// client can treat it as a weaker, unverified match (the design's "unmatched bucket").
//
// Secrets (C5): a release's downloadUrl embeds the indexer apikey in cleartext — it NEVER
// leaves the server. The grab handle exposed to the client is {guid, indexerId} only.
// Per-request Prowlarr budget is 4s; a timeout returns degraded:true, not an error (C7):
// "indexers slow" must read differently from "no releases".

import { callUpstream } from './upstream';

export interface Release {
	title: string;
	size: number;
	grabs: number;
	indexer: string;
	indexerId: number;
	guid: string; // grab handle (with indexerId) — NOT the apikey-bearing downloadUrl
	protocol: string;
	categories: number[];
	quality?: string;
	matchedBy: 'imdb' | 'tvdb' | 'fuzzy';
}

export interface ReleasesResponse {
	ok: boolean;
	degraded: boolean;
	key?: string;
	count: number;
	releases: Release[];
	reason?: string;
}

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

function parseQuality(title: string): string | undefined {
	const t = title.toLowerCase();
	// key off RESOLUTION first — WEB-DL/BluRay/etc are sources, not resolutions (a WEB-DL is
	// usually HD/UHD), so they must not fall into the SD bucket.
	if (/2160p|\buhd\b|\b4k\b/.test(t)) return 'uhd';
	if (/1080p|720p|\bfhd\b|\bhd\b/.test(t)) return 'hd';
	if (/480p|\bsd\b|dvdrip|dvdscr|\bcam\b|\bts\b/.test(t)) return 'sd';
	return undefined;
}
function leafCats(categories: unknown): number[] {
	if (!Array.isArray(categories)) return [];
	return categories.map((c) => num(get(c, 'id'))).filter((x): x is number => x != null);
}
// never expose a guid that embeds a credential — torrent indexers sometimes do (usenet here doesn't)
function safeGuid(g: unknown): string {
	const s = str(g) ?? '';
	return /[?&](api_?key|passkey|pass|token|secret)=/i.test(s) ? '' : s;
}

function toRelease(x: unknown, matchedBy: Release['matchedBy']): Release {
	const title = str(get(x, 'title')) ?? '';
	return {
		title,
		size: num(get(x, 'size')) ?? 0,
		grabs: num(get(x, 'grabs')) ?? 0,
		indexer: str(get(x, 'indexer')) ?? '',
		indexerId: num(get(x, 'indexerId')) ?? 0,
		guid: safeGuid(get(x, 'guid')),
		protocol: str(get(x, 'protocol')) ?? 'usenet',
		categories: leafCats(get(x, 'categories')),
		quality: parseQuality(title),
		matchedBy
	};
}

export interface ReleasesOpts {
	q: string;
	kind: 'movie' | 'tv';
	imdb?: string;
	tvdb?: number;
	key?: string;
}

export async function getReleases(opts: ReleasesOpts): Promise<ReleasesResponse> {
	const q = opts.q.trim();
	if (!q) return { ok: true, degraded: false, key: opts.key, count: 0, releases: [] };

	const cats = opts.kind === 'tv' ? [5000] : [2000];
	const catQuery = cats.map((c) => `categories=${c}`).join('&'); // repeated params (Prowlarr bug #2440)
	const path = `/api/v1/search?query=${encodeURIComponent(q)}&type=search&${catQuery}&limit=100`;

	const r = await callUpstream('prowlarr', path, { timeoutMs: 4000 });
	if (!r.ok || !Array.isArray(r.json)) {
		return {
			ok: false,
			degraded: true,
			key: opts.key,
			count: 0,
			releases: [],
			reason: r.error ?? 'prowlarr_unavailable'
		};
	}

	const all = r.json as unknown[];
	const imdbInt = opts.imdb ? num(opts.imdb.replace(/^tt/, '')) : undefined;

	// exact-id matches first
	const matched: Release[] = [];
	for (const x of all) {
		const relImdb = num(get(x, 'imdbId'));
		const relTvdb = num(get(x, 'tvdbId'));
		if (imdbInt && relImdb && relImdb === imdbInt) matched.push(toRelease(x, 'imdb'));
		else if (opts.tvdb && relTvdb && relTvdb === opts.tvdb) matched.push(toRelease(x, 'tvdb'));
	}

	// guarded fuzzy fallback only when no id-match landed (weak, flagged for the client).
	// Word-BOUNDARY match, not bare substring — else 'her' matches Big HERo / godfatHER / wHERe.
	let releases = matched;
	if (releases.length === 0) {
		const nq = q
			.toLowerCase()
			.replace(/[^a-z0-9 ]/g, '')
			.trim();
		if (nq.length > 2) {
			const rx = new RegExp(`\\b${nq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
			releases = all
				.filter((x) =>
					rx.test((str(get(x, 'title')) ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' '))
				)
				.map((x) => toRelease(x, 'fuzzy'));
		}
	}

	releases.sort((a, b) => b.grabs - a.grabs);
	return {
		ok: true,
		degraded: false,
		key: opts.key,
		count: releases.length,
		releases: releases.slice(0, 30)
	};
}
