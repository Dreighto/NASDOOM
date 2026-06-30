// NASDOOM BFF — Plex "Fix Match" (re-match a library item to the correct metadata).
//
// Mirrors what Plex offers: list candidate matches for a library item (optionally by a typed
// query), then apply the chosen one. Operates on a Plex library item by ratingKey.

import { callUpstream } from './upstream';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export interface MatchCandidate {
	guid: string;
	name: string;
	year?: number;
	summary?: string;
	thumb?: string;
}

/** Candidate matches for a library item — optionally narrowed by a typed title query. */
export async function getMatches(
	ratingKey: string,
	query?: string
): Promise<MatchCandidate[] | null> {
	const q: Record<string, string> = { manual: '1' };
	if (query && query.trim()) q.title = query.trim();
	const r = await callUpstream('plex', `/library/metadata/${ratingKey}/matches`, {
		query: q,
		accept: 'application/json'
	});
	if (!r.ok) return null;
	const results = get(get(r.json, 'MediaContainer'), 'SearchResult');
	return arr(results)
		.map((m) => ({
			guid: str(get(m, 'guid')) ?? '',
			name: str(get(m, 'name')) ?? '',
			year: num(get(m, 'year')),
			summary: str(get(m, 'summary')),
			thumb: str(get(m, 'thumb'))
		}))
		.filter((c) => c.guid && c.name);
}

/** Apply a chosen match — Plex re-matches the item and refreshes its metadata. */
export async function applyMatch(ratingKey: string, guid: string, name: string): Promise<boolean> {
	const r = await callUpstream('plex', `/library/metadata/${ratingKey}/match`, {
		method: 'PUT',
		query: { guid, name },
		accept: 'application/json'
	});
	return r.ok;
}
