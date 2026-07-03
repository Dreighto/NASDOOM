// NASDOOM BFF — owned-title dictionary + query correction.
//
// The correction dictionary is the operator's OWN library (Radarr movies + Sonarr series) — the
// titles they actually care about finding. Cached in-memory (5-min TTL) and built from the same
// upstream calls library.ts already makes, so it adds no new load. A small curated alias map covers
// abbreviations Damerau-Levenshtein provably cannot infer ("aot" is edit-distance-far from
// "Attack on Titan"). correctQuery() rewrites a mistyped query into the real title.

import { callUpstream } from './upstream';
import { normalize, spaceCollapse, damerauLevenshtein, distanceThreshold } from './fuzzy';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

export interface TitleEntry {
	title: string; // canonical display title
	tmdbId?: number;
	kind: 'movie' | 'tv';
	normalized: string;
	collapsed: string;
}

// abbreviations / franchise shorthands DL can't reach — extend freely.
const ALIASES: Record<string, string> = {
	aot: 'attack on titan',
	snk: 'attack on titan',
	lotr: 'lord of the rings',
	got: 'game of thrones',
	jjk: 'jujutsu kaisen',
	hxh: 'hunter x hunter',
	fma: 'fullmetal alchemist',
	fmab: 'fullmetal alchemist brotherhood',
	demonslayer: 'demon slayer',
	mha: 'my hero academia',
	bnha: 'my hero academia',
	op: 'one piece',
	tbbt: 'the big bang theory',
	b99: 'brooklyn nine nine',
	sw: 'star wars',
	mcu: 'marvel',
	dbz: 'dragon ball z'
};

let cache: { entries: TitleEntry[]; ts: number } | null = null;
const TTL_MS = 5 * 60_000;

async function buildIndex(): Promise<TitleEntry[]> {
	const [movies, series] = await Promise.allSettled([
		callUpstream('radarr', '/api/v3/movie'),
		callUpstream('sonarr', '/api/v3/series')
	]);
	const entries: TitleEntry[] = [];
	const add = (title: string | undefined, tmdbId: number | undefined, kind: 'movie' | 'tv') => {
		if (!title) return;
		entries.push({
			title,
			tmdbId,
			kind,
			normalized: normalize(title),
			collapsed: spaceCollapse(title)
		});
	};
	if (movies.status === 'fulfilled' && movies.value.ok && Array.isArray(movies.value.json)) {
		for (const m of movies.value.json as unknown[])
			add(str(get(m, 'title')), num(get(m, 'tmdbId')), 'movie');
	}
	if (series.status === 'fulfilled' && series.value.ok && Array.isArray(series.value.json)) {
		for (const s of series.value.json as unknown[])
			add(str(get(s, 'title')), num(get(s, 'tmdbId')), 'tv');
	}
	return entries;
}

export async function ownedTitles(): Promise<TitleEntry[]> {
	if (cache && Date.now() - cache.ts < TTL_MS) return cache.entries;
	const entries = await buildIndex();
	// don't cache an empty index (arr was briefly unreachable) — retry next call
	if (entries.length) cache = { entries, ts: Date.now() };
	return entries;
}

export interface Correction {
	corrected: string; // the query to actually search upstream (may equal the input)
	didYouMean?: { title: string; tmdbId?: number; kind: 'movie' | 'tv' }; // show a chip when we changed it
}

/**
 * Rewrite a possibly-mistyped query to the best owned-title match. Returns the original when the
 * query already matches something well (exact/prefix) or nothing is close enough.
 */
export async function correctQuery(query: string): Promise<Correction> {
	const raw = query.trim();
	const nq = normalize(raw);
	if (nq.length < 2) return { corrected: raw };

	// alias hit wins outright
	const alias = ALIASES[nq.replace(/ /g, '')];
	if (alias) {
		const hit = (await ownedTitles()).find((e) => e.normalized === alias);
		return {
			corrected: hit?.title ?? alias,
			didYouMean: hit ? { title: hit.title, tmdbId: hit.tmdbId, kind: hit.kind } : undefined
		};
	}

	const entries = await ownedTitles();
	if (!entries.length) return { corrected: raw };

	const cq = spaceCollapse(raw);
	// already a strong match? leave it alone (don't "correct" a good query).
	if (
		entries.some((e) => e.normalized === nq || e.normalized.startsWith(nq) || e.collapsed === cq)
	) {
		return { corrected: raw };
	}

	const maxD = distanceThreshold(nq.length);
	let best: { entry: TitleEntry; dist: number } | null = null;
	for (const e of entries) {
		// compare against both the spaced and space-collapsed forms; take the smaller distance
		const d = Math.min(
			damerauLevenshtein(nq, e.normalized, maxD),
			damerauLevenshtein(cq, e.collapsed, maxD)
		);
		if (d <= maxD && (!best || d < best.dist)) best = { entry: e, dist: d };
		if (best?.dist === 0) break;
	}
	if (!best) return { corrected: raw };
	return {
		corrected: best.entry.title,
		didYouMean: { title: best.entry.title, tmdbId: best.entry.tmdbId, kind: best.entry.kind }
	};
}
