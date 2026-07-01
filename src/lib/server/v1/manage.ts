// NASDOOM BFF — MANAGE: edit the version of an already-in-library title (Radarr/Sonarr interactive
// search + file management). This is the "the grab was bad / wrong audio-language" fix, in-app.
//
// The diagnostic that matters: the current file's quality + LANGUAGES + audio/subs — so a German
// dual-lang grab (audio ger/eng, subs ger) is obvious at a glance — plus a manual release search
// (every candidate with quality/size/languages/seeders/score/rejections) so the user grabs a proper
// English release, and a delete for the bad file.
//
// Movies (Radarr) first; TV (Sonarr, per-episode) extends the same shape.

import { randomBytes } from 'node:crypto';
import { callUpstream } from './upstream';
import type { ServiceId } from './types';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function sizeText(bytes?: number): string {
	if (!bytes || bytes <= 0) return '—';
	const gb = bytes / 1e9;
	return gb >= 1 ? `${gb.toFixed(2)} GB` : `${Math.round(bytes / 1e6)} MB`;
}
const langNames = (v: unknown): string[] =>
	arr(v)
		.map((l) => str(get(l, 'name')))
		.filter((n): n is string => !!n);

const svcFor = (kind: 'movie' | 'tv'): ServiceId => (kind === 'tv' ? 'sonarr' : 'radarr');

export interface ManagedFile {
	fileId: number;
	quality?: string;
	languages: string[];
	audioLanguages?: string;
	audioCodec?: string;
	audioChannels?: number;
	subtitles?: string;
	size: number;
	sizeText: string;
	relativePath?: string;
}
export interface ManagedItem {
	arrId?: number;
	title?: string;
	monitored?: boolean;
	qualityProfileId?: number;
	hasFile: boolean;
	files: ManagedFile[];
}
export interface ReleaseOption {
	grabId: string;
	title: string;
	quality?: string;
	size: number;
	sizeText: string;
	languages: string[];
	seeders?: number;
	score?: number;
	indexer?: string;
	approved: boolean; // Radarr would auto-grab it (no rejections)
	rejections: string[];
}

// opaque grabId → the raw {guid, indexerId} a manual grab needs. In-memory, 30-min TTL.
const relCache = new Map<
	string,
	{ guid: string; indexerId: number; service: ServiceId; ts: number }
>();
function cacheRelease(guid: string, indexerId: number, service: ServiceId): string {
	const id = randomBytes(12).toString('hex');
	relCache.set(id, { guid, indexerId, service, ts: Date.now() });
	for (const [k, v] of relCache) if (Date.now() - v.ts > 30 * 60_000) relCache.delete(k);
	return id;
}

async function movieIdByTmdb(tmdbId: number): Promise<number | undefined> {
	const r = await callUpstream('radarr', '/api/v3/movie', { query: { tmdbId: String(tmdbId) } });
	if (r.ok && Array.isArray(r.json) && r.json.length) return num(get(r.json[0], 'id'));
	return undefined;
}

function toManagedFile(f: unknown): ManagedFile {
	const mi = get(f, 'mediaInfo');
	const size = num(get(f, 'size')) ?? 0;
	return {
		fileId: num(get(f, 'id')) ?? 0,
		quality: str(get(get(get(f, 'quality'), 'quality'), 'name')),
		languages: langNames(get(f, 'languages')),
		audioLanguages: str(get(mi, 'audioLanguages')),
		audioCodec: str(get(mi, 'audioCodec')),
		audioChannels: num(get(mi, 'audioChannels')),
		subtitles: str(get(mi, 'subtitles')),
		size,
		sizeText: sizeText(size),
		relativePath: str(get(f, 'relativePath'))
	};
}

/** Current library item + its file(s) with the audio/subtitle/language diagnostic. Movies for now. */
export async function getManaged(
	kind: 'movie' | 'tv',
	tmdbId: number
): Promise<ManagedItem | null> {
	if (kind !== 'movie') return null; // TV is per-episode; not yet
	const arrId = await movieIdByTmdb(tmdbId);
	if (!arrId) return null;
	const m = await callUpstream('radarr', `/api/v3/movie/${arrId}`);
	const files = await callUpstream('radarr', '/api/v3/moviefile', {
		query: { movieId: String(arrId) }
	});
	return {
		arrId,
		title: str(get(m.json, 'title')),
		monitored: get(m.json, 'monitored') === true,
		qualityProfileId: num(get(m.json, 'qualityProfileId')),
		hasFile: get(m.json, 'hasFile') === true,
		files: (files.ok && Array.isArray(files.json) ? files.json : []).map(toManagedFile)
	};
}

/** Interactive search — every candidate release with the fields the picker needs to swap a version. */
export async function searchReleases(
	kind: 'movie' | 'tv',
	tmdbId: number
): Promise<{ releases: ReleaseOption[] } | null> {
	if (kind !== 'movie') return null;
	const arrId = await movieIdByTmdb(tmdbId);
	if (!arrId) return null;
	const r = await callUpstream('radarr', '/api/v3/release', {
		query: { movieId: String(arrId) },
		timeoutMs: 45_000
	});
	if (!r.ok || !Array.isArray(r.json)) return { releases: [] };
	const releases: ReleaseOption[] = r.json.map((rel) => {
		const guid = str(get(rel, 'guid')) ?? '';
		const indexerId = num(get(rel, 'indexerId')) ?? 0;
		const rejections = arr(get(rel, 'rejections'))
			.map((x) => str(x) ?? '')
			.filter(Boolean);
		return {
			grabId: guid && indexerId ? cacheRelease(guid, indexerId, 'radarr') : '',
			title: str(get(rel, 'title')) ?? '',
			quality: str(get(get(get(rel, 'quality'), 'quality'), 'name')),
			size: num(get(rel, 'size')) ?? 0,
			sizeText: sizeText(num(get(rel, 'size'))),
			languages: langNames(get(rel, 'languages')),
			seeders: num(get(rel, 'seeders')),
			score: num(get(rel, 'customFormatScore')),
			indexer: str(get(rel, 'indexer')),
			approved: rejections.length === 0,
			rejections
		};
	});
	return { releases };
}

/** Manually grab a chosen release (overrides Radarr's profile/upgrade rejections). */
export async function grabRelease(grabId: string): Promise<{ ok: boolean; error?: string }> {
	const entry = relCache.get(grabId);
	if (!entry) return { ok: false, error: 'expired' };
	const r = await callUpstream(entry.service, '/api/v3/release', {
		method: 'POST',
		body: { guid: entry.guid, indexerId: entry.indexerId }
	});
	if (r.ok) relCache.delete(grabId);
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'grab_failed') };
}

/** Delete a bad file (the new grab can also just upgrade over it). */
export async function deleteFile(
	kind: 'movie' | 'tv',
	fileId: number
): Promise<{ ok: boolean; error?: string }> {
	const path = kind === 'tv' ? `/api/v3/episodefile/${fileId}` : `/api/v3/moviefile/${fileId}`;
	const r = await callUpstream(svcFor(kind), path, { method: 'DELETE' });
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'delete_failed') };
}
