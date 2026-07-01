// NASDOOM BFF — FIND: raw indexer search for NON-video content (music, software, games, books).
//
// Unlike OMNI (movies/TV, which have a TMDB catalog + an arr to manage them), these categories
// have no metadata catalog and no arr on this stack, so this is a straight Prowlarr search →
// release list → one-tap grab to SABnzbd (no Lidarr/Readarr needed).
//
// Security (C5, same as releases.ts): a release's downloadUrl embeds the indexer apikey in
// cleartext and NEVER reaches the client. We cache it server-side keyed by a random grabId; the
// client only ever holds the opaque grabId and sends it back to grab.

import { callUpstream } from './upstream';
import { randomBytes } from 'crypto';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

/** Newznab top-level category groups per FIND scope. */
const SCOPE_CATS: Record<string, number[]> = {
	music: [3000],
	software: [4000], // PC (apps; also parents PC/Games)
	games: [1000, 4050], // Console + PC/Games
	books: [7000]
};

const TOP_LABEL: Record<number, string> = {
	1000: 'Games',
	2000: 'Movies',
	3000: 'Music',
	4000: 'Software',
	5000: 'TV',
	6000: 'XXX',
	7000: 'Books',
	8000: 'Other'
};
function catLabel(ids: number[], scope: string): string {
	// keep standard newznab top-levels only (indexers also emit 100000+ dupes that pollute ids[0]),
	// and prefer the category that matches what the user actually searched.
	const tops = ids.filter((i) => i >= 1000 && i < 10000).map((i) => Math.floor(i / 1000) * 1000);
	const want: Record<string, number[]> = {
		music: [3000],
		software: [4000],
		games: [1000, 4000],
		books: [7000]
	};
	const pick = tops.find((t) => (want[scope] ?? []).includes(t)) ?? tops[0];
	return (pick != null && TOP_LABEL[pick]) || scope.charAt(0).toUpperCase() + scope.slice(1);
}
function leafCats(categories: unknown): number[] {
	if (!Array.isArray(categories)) return [];
	return categories.map((c) => num(get(c, 'id'))).filter((x): x is number => x != null);
}

export interface FindItem {
	grabId: string;
	title: string;
	size: number;
	grabs: number;
	indexer: string;
	ageDays?: number;
	category: string;
	protocol: string;
}
export interface FindResponse {
	ok: boolean;
	degraded: boolean;
	scope: string;
	count: number;
	items: FindItem[];
	reason?: string;
}

// grabId → { nzb downloadUrl (apikey-bearing), SAB category }. In-memory, short-lived: a grab
// follows a search by seconds/minutes; if the BFF restarts in between, the client re-searches.
interface GrabEntry {
	url: string;
	cat: string;
	ts: number;
}
const grabCache = new Map<string, GrabEntry>();
const GRAB_TTL = 30 * 60 * 1000;
const GRAB_MAX = 4000;
function sweep() {
	const now = Date.now();
	for (const [k, v] of grabCache) if (now - v.ts > GRAB_TTL) grabCache.delete(k);
	if (grabCache.size > GRAB_MAX) {
		// drop the oldest entries down to half capacity
		const sorted = [...grabCache.entries()].sort((a, b) => a[1].ts - b[1].ts);
		for (const [k] of sorted.slice(0, grabCache.size - GRAB_MAX / 2)) grabCache.delete(k);
	}
}

export function scopes(): string[] {
	return Object.keys(SCOPE_CATS);
}

export async function findContent(q: string, scope: string): Promise<FindResponse> {
	const query = q.trim();
	const cats = SCOPE_CATS[scope];
	if (!cats) return { ok: false, degraded: false, scope, count: 0, items: [], reason: 'bad_scope' };
	if (!query) return { ok: true, degraded: false, scope, count: 0, items: [] };

	const catQuery = cats.map((c) => `categories=${c}`).join('&'); // repeated params (Prowlarr #2440)
	const path = `/api/v1/search?query=${encodeURIComponent(query)}&type=search&${catQuery}&limit=100`;
	const r = await callUpstream('prowlarr', path, { timeoutMs: 6000 });
	if (!r.ok || !Array.isArray(r.json)) {
		return {
			ok: false,
			degraded: true,
			scope,
			count: 0,
			items: [],
			reason: r.error ?? 'prowlarr_unavailable'
		};
	}

	sweep();
	const items: FindItem[] = [];
	for (const x of r.json as unknown[]) {
		const url = str(get(x, 'downloadUrl'));
		if (!url) continue; // not grabbable
		const grabId = randomBytes(12).toString('hex');
		grabCache.set(grabId, { url, cat: scope, ts: Date.now() });
		items.push({
			grabId,
			title: str(get(x, 'title')) ?? '',
			size: num(get(x, 'size')) ?? 0,
			grabs: num(get(x, 'grabs')) ?? 0,
			indexer: str(get(x, 'indexer')) ?? '',
			ageDays: num(get(x, 'age')),
			category: catLabel(leafCats(get(x, 'categories')), scope),
			protocol: str(get(x, 'protocol')) ?? 'usenet'
		});
	}
	items.sort((a, b) => b.grabs - a.grabs); // popularity-first
	return { ok: true, degraded: false, scope, count: items.length, items: items.slice(0, 50) };
}

/**
 * Grab a previously-searched release → SABnzbd via addurl.
 * `share=true` sends it to the `share` SAB category (completes into the Transfer folder → appears
 * on files.logueos.xyz); otherwise it uses the scope category (private, non-arr).
 */
export async function grab(
	grabId: string,
	share = false
): Promise<{ ok: boolean; error?: string }> {
	const entry = grabCache.get(grabId);
	if (!entry) return { ok: false, error: 'expired' }; // search again
	const cat = share ? 'share' : entry.cat;
	const r = await callUpstream('sabnzbd', '/api', {
		query: { mode: 'addurl', name: entry.url, cat, output: 'json' }
	});
	if (!r.ok) return { ok: false, error: r.error ?? 'sab_unreachable' };
	const ok = get(r.json, 'status') === true || Array.isArray(get(r.json, 'nzo_ids'));
	if (ok) grabCache.delete(grabId); // single-use
	return { ok, error: ok ? undefined : 'sab_rejected' };
}
