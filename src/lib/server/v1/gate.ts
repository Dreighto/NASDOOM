// NASDOOM BFF — TV storage gate.
//
// Big multi-season series eat a lot of disk, so the operator wants them held for explicit approval
// instead of firing off automatically. Rule (operator, 2026-07-03): gate a TV series if it spans
// MORE THAN ONE SEASON, or is a single season with 12+ episodes. Movies and small single-season
// shows are never gated — they add immediately.

import { callUpstream } from './upstream';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined =>
	typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : undefined;

export interface SeriesSize {
	seasons: number; // real seasons (specials/season 0 excluded)
	episodes: number; // total aired/announced episodes
}

/** Season + episode counts for a TMDB series id, via Jellyseerr's TMDB proxy. null if unknown. */
export async function seriesSize(tmdbId: number): Promise<SeriesSize | null> {
	const r = await callUpstream('jellyseerr', `/api/v1/tv/${tmdbId}`);
	if (!r.ok || !r.json) return null;
	const segs = Array.isArray(get(r.json, 'seasons'))
		? (get(r.json, 'seasons') as unknown[]).filter((s) => (num(get(s, 'seasonNumber')) ?? 0) > 0)
		: [];
	const seasons = num(get(r.json, 'numberOfSeasons')) ?? segs.length;
	const episodes =
		num(get(r.json, 'numberOfEpisodes')) ??
		segs.reduce((a: number, s) => a + (num(get(s, 'episodeCount')) ?? 0), 0);
	return { seasons, episodes };
}

/** Whether a title should be held for the operator's approval before it's grabbed. */
export function shouldGate(kind: 'movie' | 'tv', size: SeriesSize | null): boolean {
	if (kind !== 'tv' || !size) return false; // movies + unknown-size never gate
	return size.seasons > 1 || size.episodes >= 12;
}

/** Human summary of why a series is gated, for the approval card ("5 seasons · 60 episodes"). */
export function sizeSummary(size: SeriesSize): string {
	const s = `${size.seasons} season${size.seasons === 1 ? '' : 's'}`;
	const e = `${size.episodes} episode${size.episodes === 1 ? '' : 's'}`;
	return `${s} · ${e}`;
}
