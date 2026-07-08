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
import { get, numOrUndef as num, str } from './_util';
import type { ServiceId } from './types';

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
	resolution?: string; // e.g. "1080p" — from quality.quality.resolution
	score?: number; // this file's TRaSH custom-format score
	languages: string[];
	audioLanguages?: string;
	audioCodec?: string;
	audioChannels?: number;
	videoCodec?: string;
	container?: string;
	subtitles?: string;
	size: number;
	sizeText: string;
	relativePath?: string;
	dateAdded?: string; // ISO — when the arr grabbed/imported this file
}
export interface ManagedSeason {
	seasonNumber: number;
	monitored: boolean;
	episodeCount: number;
	episodeFileCount: number;
}
export interface ManagedEpisode {
	id: number;
	seasonNumber: number;
	episodeNumber: number;
	absoluteEpisodeNumber?: number;
	title?: string;
	monitored: boolean;
	hasFile: boolean;
	file?: ManagedFile;
	airDateUtc?: string;
}
export interface ManagedItem {
	arrId?: number;
	title?: string;
	monitored?: boolean;
	qualityProfileId?: number;
	hasFile: boolean;
	files: ManagedFile[];
	// TV/anime only:
	seriesType?: string; // 'standard' | 'daily' | 'anime'
	seasonFolder?: boolean;
	seasons?: ManagedSeason[];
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
	scoreDelta?: number; // release score − current file score (+ = upgrade, − = downgrade)
	indexer?: string;
	approved: boolean; // Radarr would auto-grab it (no rejections)
	rejections: string[];
}
/** The score context for a title — lets the client draw the cutoff arc + upgrade badges. */
export interface ScoreContext {
	currentFileScore: number;
	cutoffFormatScore: number; // profile's cutoff (score at/above = "profile satisfied")
	minUpgradeFormatScore: number; // min score jump the arr requires to auto-upgrade
	hasFile: boolean;
}

// opaque grabId → the raw {guid, indexerId} a manual grab needs. In-memory, 30-min TTL.
const relCache = new Map<
	string,
	{ guid: string; indexerId: number; service: ServiceId; ts: number }
>();
const REL_MAX = 4000;
function cacheRelease(guid: string, indexerId: number, service: ServiceId): string {
	const id = randomBytes(12).toString('hex');
	relCache.set(id, { guid, indexerId, service, ts: Date.now() });
	for (const [k, v] of relCache) if (Date.now() - v.ts > 30 * 60_000) relCache.delete(k);
	// hard size cap (audit): halve oldest-first if a burst of searches outruns the TTL sweep
	if (relCache.size > REL_MAX) {
		const byAge = [...relCache.entries()].sort((a, b) => a[1].ts - b[1].ts);
		for (const [k] of byAge.slice(0, Math.floor(byAge.length / 2))) relCache.delete(k);
	}
	return id;
}

async function movieIdByTmdb(tmdbId: number): Promise<number | undefined> {
	const r = await callUpstream('radarr', '/api/v3/movie', { query: { tmdbId: String(tmdbId) } });
	if (r.ok && Array.isArray(r.json) && r.json.length) return num(get(r.json[0], 'id'));
	return undefined;
}

/** Sonarr has no tmdbId filter on /series — fetch the list and match on the tmdbId field. */
async function seriesRecordByTmdb(tmdbId: number): Promise<Record<string, unknown> | undefined> {
	const r = await callUpstream('sonarr', '/api/v3/series');
	if (!r.ok || !Array.isArray(r.json)) return undefined;
	const hit = (r.json as unknown[]).find((s) => num(get(s, 'tmdbId')) === tmdbId);
	return hit && typeof hit === 'object' ? (hit as Record<string, unknown>) : undefined;
}

/** The arr id + service for either kind, resolved from tmdbId. */
async function arrRef(
	kind: 'movie' | 'tv',
	tmdbId: number
): Promise<{ service: ServiceId; arrId: number } | undefined> {
	if (kind === 'movie') {
		const id = await movieIdByTmdb(tmdbId);
		return id ? { service: 'radarr', arrId: id } : undefined;
	}
	const rec = await seriesRecordByTmdb(tmdbId);
	const id = num(get(rec, 'id'));
	return id ? { service: 'sonarr', arrId: id } : undefined;
}

function toManagedSeason(s: unknown): ManagedSeason {
	const stats = get(s, 'statistics');
	return {
		seasonNumber: num(get(s, 'seasonNumber')) ?? 0,
		monitored: get(s, 'monitored') === true,
		episodeCount: num(get(stats, 'totalEpisodeCount')) ?? num(get(stats, 'episodeCount')) ?? 0,
		episodeFileCount: num(get(stats, 'episodeFileCount')) ?? 0
	};
}

/** TV/anime library item — series-level state + per-season monitor/count summary. */
async function getManagedTv(tmdbId: number): Promise<ManagedItem | null> {
	const rec = await seriesRecordByTmdb(tmdbId);
	if (!rec) return null;
	const seasons = arr(get(rec, 'seasons'))
		.map(toManagedSeason)
		.sort((a, b) => a.seasonNumber - b.seasonNumber);
	const stats = get(rec, 'statistics');
	return {
		arrId: num(get(rec, 'id')),
		title: str(get(rec, 'title')),
		monitored: get(rec, 'monitored') === true,
		qualityProfileId: num(get(rec, 'qualityProfileId')),
		hasFile: (num(get(stats, 'episodeFileCount')) ?? 0) > 0,
		files: [],
		seriesType: str(get(rec, 'seriesType')),
		seasonFolder: get(rec, 'seasonFolder') === true,
		seasons
	};
}

function containerFromPath(path?: string): string | undefined {
	if (!path) return undefined;
	const m = /\.([a-zA-Z0-9]+)$/.exec(path);
	return m ? m[1].toUpperCase() : undefined;
}

function toManagedFile(f: unknown): ManagedFile {
	const mi = get(f, 'mediaInfo');
	const size = num(get(f, 'size')) ?? 0;
	const relativePath = str(get(f, 'relativePath'));
	const qualityObj = get(get(f, 'quality'), 'quality');
	const resolutionPx = num(get(qualityObj, 'resolution'));
	return {
		fileId: num(get(f, 'id')) ?? 0,
		quality: str(get(qualityObj, 'name')),
		resolution: resolutionPx ? `${resolutionPx}p` : str(get(mi, 'resolution')),
		score: num(get(f, 'customFormatScore')),
		languages: langNames(get(f, 'languages')),
		audioLanguages: str(get(mi, 'audioLanguages')),
		audioCodec: str(get(mi, 'audioCodec')),
		audioChannels: num(get(mi, 'audioChannels')),
		videoCodec: str(get(mi, 'videoCodec')),
		container: containerFromPath(relativePath),
		subtitles: str(get(mi, 'subtitles')),
		size,
		sizeText: sizeText(size),
		relativePath,
		dateAdded: str(get(f, 'dateAdded'))
	};
}

/** Current library item + its file(s) with the audio/subtitle/language diagnostic. Movies for now. */
export async function getManaged(
	kind: 'movie' | 'tv',
	tmdbId: number
): Promise<ManagedItem | null> {
	if (kind === 'tv') return getManagedTv(tmdbId);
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
	tmdbId: number,
	opts: { episodeId?: number } = {}
): Promise<{ releases: ReleaseOption[]; context: ScoreContext } | null> {
	const ref = await arrRef(kind, tmdbId);
	if (!ref) return null;

	// interactive search + the score context (current file score + profile cutoff), in parallel
	const [r, item, files] = await Promise.all([
		callUpstream(ref.service, '/api/v3/release', {
			query:
				kind === 'movie'
					? { movieId: String(ref.arrId) }
					: { seriesId: String(ref.arrId), episodeId: String(opts.episodeId) },
			timeoutMs: 45_000
		}),
		callUpstream(ref.service, arrItemPath(ref.service, ref.arrId)),
		kind === 'movie'
			? callUpstream('radarr', '/api/v3/moviefile', { query: { movieId: String(ref.arrId) } })
			: opts.episodeId
				? callUpstream('sonarr', `/api/v3/episodefile/${opts.episodeId}`) // This is wrong, episodeId is not fileId
				: Promise.resolve({ ok: false, json: null })
	]);

	// Fix: for TV/Episode, we need to get the fileId from the episode record first if we want current score.
	let currentFileScore = 0;
	let hasFile = false;

	if (kind === 'movie') {
		currentFileScore =
			files.ok && Array.isArray(files.json) && files.json.length
				? (num(get(files.json[0], 'customFormatScore')) ?? 0)
				: 0;
		hasFile = get(item.json, 'hasFile') === true;
	} else if (opts.episodeId) {
		const epR = await callUpstream('sonarr', `/api/v3/episode/${opts.episodeId}`);
		const fileId = num(get(epR.json, 'episodeFileId'));
		hasFile = get(epR.json, 'hasFile') === true;
		if (fileId) {
			const fileR = await callUpstream('sonarr', `/api/v3/episodefile/${fileId}`);
			currentFileScore = num(get(fileR.json, 'customFormatScore')) ?? 0;
		}
	}

	let cutoffFormatScore = 0;
	let minUpgradeFormatScore = 0;
	const profileId = num(get(item.json, 'qualityProfileId'));
	if (profileId) {
		const prof = await callUpstream(ref.service, `/api/v3/qualityprofile/${profileId}`);
		cutoffFormatScore = num(get(prof.json, 'cutoffFormatScore')) ?? 0;
		minUpgradeFormatScore =
			num(get(prof.json, 'minUpgradeFormatScore')) ?? num(get(prof.json, 'minFormatScore')) ?? 0;
	}
	const context: ScoreContext = {
		currentFileScore,
		cutoffFormatScore,
		minUpgradeFormatScore,
		hasFile
	};
	if (!r.ok || !Array.isArray(r.json)) return { releases: [], context };
	const releases: ReleaseOption[] = r.json.map((rel) => {
		const guid = str(get(rel, 'guid')) ?? '';
		const indexerId = num(get(rel, 'indexerId')) ?? 0;
		const rejections = arr(get(rel, 'rejections'))
			.map((x) => str(x) ?? '')
			.filter(Boolean);
		const relScore = num(get(rel, 'customFormatScore'));
		return {
			grabId: guid && indexerId ? cacheRelease(guid, indexerId, ref.service) : '',
			title: str(get(rel, 'title')) ?? '',
			quality: str(get(get(get(rel, 'quality'), 'quality'), 'name')),
			size: num(get(rel, 'size')) ?? 0,
			sizeText: sizeText(num(get(rel, 'size'))),
			languages: langNames(get(rel, 'languages')),
			seeders: num(get(rel, 'seeders')),
			score: relScore,
			scoreDelta: hasFile ? (relScore ?? 0) - currentFileScore : undefined,
			indexer: str(get(rel, 'indexer')),
			approved: rejections.length === 0,
			rejections
		};
	});
	return { releases, context };
}

/** arr resource path for a title: Radarr /movie/{id} or Sonarr /series/{id}. */
const arrItemPath = (service: ServiceId, arrId: number): string =>
	service === 'sonarr' ? `/api/v3/series/${arrId}` : `/api/v3/movie/${arrId}`;

/**
 * Read-modify-write a title record (both arrs require the FULL object on PUT). Patches the fields
 * in `changes` onto the current record and writes it back. Works for movie AND TV.
 */
async function patchTitle(
	kind: 'movie' | 'tv',
	tmdbId: number,
	changes: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
	const ref = await arrRef(kind, tmdbId);
	if (!ref) return { ok: false, error: 'not_managed' };
	const path = arrItemPath(ref.service, ref.arrId);
	const cur = await callUpstream(ref.service, path);
	if (!cur.ok || typeof cur.json !== 'object' || cur.json === null)
		return { ok: false, error: 'fetch_failed' };
	const body = { ...(cur.json as Record<string, unknown>), ...changes };
	const r = await callUpstream(ref.service, path, { method: 'PUT', body });
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'update_failed') };
}

/** Change a title's quality profile (Read/Apply — picks from existing profiles, never authors one). */
export function setQualityProfile(
	kind: 'movie' | 'tv',
	tmdbId: number,
	qualityProfileId: number
): Promise<{ ok: boolean; error?: string }> {
	return patchTitle(kind, tmdbId, { qualityProfileId });
}

/** Toggle monitoring on a title (movie or whole series). */
export function setMonitored(
	kind: 'movie' | 'tv',
	tmdbId: number,
	monitored: boolean
): Promise<{ ok: boolean; error?: string }> {
	return patchTitle(kind, tmdbId, { monitored });
}

/** Set Sonarr series type — 'standard' | 'daily' | 'anime' (anime = absolute numbering + matching). */
export function setSeriesType(
	tmdbId: number,
	seriesType: string
): Promise<{ ok: boolean; error?: string }> {
	if (!['standard', 'daily', 'anime'].includes(seriesType))
		return Promise.resolve({ ok: false, error: 'bad_series_type' });
	return patchTitle('tv', tmdbId, { seriesType });
}

/** Toggle a single season's monitoring (flips the seasons[] entry, cascades to its episodes). */
export async function setSeasonMonitored(
	tmdbId: number,
	seasonNumber: number,
	monitored: boolean
): Promise<{ ok: boolean; error?: string }> {
	const ref = await arrRef('tv', tmdbId);
	if (!ref) return { ok: false, error: 'not_managed' };
	const path = arrItemPath('sonarr', ref.arrId);
	const cur = await callUpstream('sonarr', path);
	if (!cur.ok || typeof cur.json !== 'object' || cur.json === null)
		return { ok: false, error: 'fetch_failed' };
	const rec = cur.json as Record<string, unknown>;
	const seasons = arr(get(rec, 'seasons')).map((s) => {
		if (num(get(s, 'seasonNumber')) === seasonNumber)
			return { ...(s as Record<string, unknown>), monitored };
		return s;
	});
	const r = await callUpstream('sonarr', path, {
		method: 'PUT',
		body: { ...rec, seasons }
	});
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'update_failed') };
}

/** Episodes for one season (lazy — only fetched when a season row is expanded). */
export async function getEpisodes(
	tmdbId: number,
	seasonNumber: number
): Promise<ManagedEpisode[] | null> {
	const ref = await arrRef('tv', tmdbId);
	if (!ref) return null;
	const [epR, filesR] = await Promise.all([
		callUpstream('sonarr', '/api/v3/episode', {
			query: { seriesId: String(ref.arrId), seasonNumber: String(seasonNumber) }
		}),
		callUpstream('sonarr', '/api/v3/episodefile', {
			query: { seriesId: String(ref.arrId) }
		})
	]);
	if (!epR.ok || !Array.isArray(epR.json)) return [];
	const files = arr(filesR.json).map(toManagedFile);
	const fileMap = new Map(files.map((f) => [f.fileId, f]));

	return (epR.json as unknown[])
		.map((e) => {
			const fileId = num(get(e, 'episodeFileId'));
			return {
				id: num(get(e, 'id')) ?? 0,
				seasonNumber: num(get(e, 'seasonNumber')) ?? 0,
				episodeNumber: num(get(e, 'episodeNumber')) ?? 0,
				absoluteEpisodeNumber: num(get(e, 'absoluteEpisodeNumber')),
				title: str(get(e, 'title')),
				monitored: get(e, 'monitored') === true,
				hasFile: get(e, 'hasFile') === true,
				file: fileId ? fileMap.get(fileId) : undefined,
				airDateUtc: str(get(e, 'airDateUtc'))
			};
		})
		.sort((a, b) => a.episodeNumber - b.episodeNumber);
}

/** Toggle monitoring on specific episodes (the one dedicated Sonarr monitor endpoint). */
export async function setEpisodeMonitored(
	episodeIds: number[],
	monitored: boolean
): Promise<{ ok: boolean; error?: string }> {
	if (!episodeIds.length) return { ok: false, error: 'no_episodes' };
	const r = await callUpstream('sonarr', '/api/v3/episode/monitor', {
		method: 'PUT',
		body: { episodeIds, monitored }
	});
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'update_failed') };
}

/** Kick an indexer search — whole season or specific episodes (Trigger, async in Sonarr). */
export async function searchTv(
	tmdbId: number,
	opts: { seasonNumber?: number; episodeIds?: number[] }
): Promise<{ ok: boolean; error?: string }> {
	const ref = await arrRef('tv', tmdbId);
	if (!ref) return { ok: false, error: 'not_managed' };
	let body: Record<string, unknown>;
	if (opts.episodeIds?.length) {
		body = { name: 'EpisodeSearch', episodeIds: opts.episodeIds };
	} else if (opts.seasonNumber !== undefined) {
		body = { name: 'SeasonSearch', seriesId: ref.arrId, seasonNumber: opts.seasonNumber };
	} else {
		body = { name: 'SeriesSearch', seriesId: ref.arrId };
	}
	const r = await callUpstream('sonarr', '/api/v3/command', { method: 'POST', body });
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'search_failed') };
}

/**
 * Two-toggle title delete (the ONLY delete path — never raw Plex). Removes the movie/series from the
 * arr, optionally deleting files from disk and/or adding an import exclusion so it won't re-grab.
 */
export async function deleteTitle(
	kind: 'movie' | 'tv',
	tmdbId: number,
	deleteFiles: boolean,
	addImportExclusion: boolean
): Promise<{ ok: boolean; error?: string }> {
	const ref = await arrRef(kind, tmdbId);
	if (!ref) return { ok: false, error: 'not_managed' };
	const path = arrItemPath(ref.service, ref.arrId);
	const r = await callUpstream(ref.service, path, {
		method: 'DELETE',
		query: {
			deleteFiles: String(deleteFiles),
			addImportExclusion: String(addImportExclusion)
		}
	});
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'delete_failed') };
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
	// verify the file record actually exists before issuing a destructive DELETE (audit):
	// a stale/guessed id gets a clean 404 instead of a blind arr delete.
	const exists = await callUpstream(svcFor(kind), path);
	if (!exists.ok) return { ok: false, error: 'file_not_found' };
	const r = await callUpstream(svcFor(kind), path, { method: 'DELETE' });
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'delete_failed') };
}

/** Blocklist the most recent GRABBED release matching a history filter (arr eventType 1). Marking it
 * failed adds it to the blocklist so the same bad release is never grabbed again. */
async function blocklistLastGrab(
	service: ServiceId,
	filter: Record<string, string>
): Promise<boolean> {
	const h = await callUpstream(service, '/api/v3/history', {
		query: {
			page: '1',
			pageSize: '30',
			sortKey: 'date',
			sortDirection: 'descending',
			eventType: '1',
			...filter
		}
	});
	if (!h.ok) return false;
	const rec = arr(get(h.json, 'records'))[0];
	const id = num(get(rec, 'id'));
	if (id == null) return false;
	const f = await callUpstream(service, `/api/v3/history/failed/${id}`, { method: 'POST' });
	return f.ok;
}

/**
 * REPLACE a bad release — the plain-language "this one's bad, get me another" action.
 * For each target it: (1) deletes the current file, (2) blocklists the release that produced it so
 * the arr won't grab it again, (3) searches for a fresh release. Movie, episode(s), or a season.
 * Destructive (deletes the file) — the app gates it behind a confirm. Uses ONLY arr file-delete,
 * never a raw Plex call (canon hard rule).
 */
export async function replaceRelease(
	kind: 'movie' | 'tv',
	tmdbId: number,
	opts: { episodeIds?: number[]; seasonNumber?: number } = {}
): Promise<{ ok: boolean; replaced: number; error?: string }> {
	const ref = await arrRef(kind, tmdbId);
	if (!ref) return { ok: false, replaced: 0, error: 'not_managed' };

	if (kind === 'movie') {
		const filesR = await callUpstream('radarr', '/api/v3/moviefile', {
			query: { movieId: String(ref.arrId) }
		});
		let replaced = 0;
		if (filesR.ok) {
			for (const f of arr(filesR.json)) {
				const fid = num(get(f, 'id'));
				if (fid != null) {
					await callUpstream('radarr', `/api/v3/moviefile/${fid}`, { method: 'DELETE' });
					replaced++;
				}
			}
		}
		await blocklistLastGrab('radarr', { movieId: String(ref.arrId) });
		await callUpstream('radarr', '/api/v3/command', {
			method: 'POST',
			body: { name: 'MoviesSearch', movieIds: [ref.arrId] }
		});
		return { ok: true, replaced };
	}

	// TV — resolve the target episodes (explicit ids, or every episode in a season that has a file).
	let episodeIds = opts.episodeIds ?? [];
	if (!episodeIds.length && opts.seasonNumber !== undefined) {
		const epR = await callUpstream('sonarr', '/api/v3/episode', {
			query: { seriesId: String(ref.arrId), seasonNumber: String(opts.seasonNumber) }
		});
		if (epR.ok) {
			episodeIds = arr(epR.json)
				.filter((e) => get(e, 'hasFile') === true)
				.map((e) => num(get(e, 'id')))
				.filter((x): x is number => x != null);
		}
	}
	if (!episodeIds.length) return { ok: false, replaced: 0, error: 'no_target' };

	let replaced = 0;
	for (const epId of episodeIds) {
		const epR = await callUpstream('sonarr', `/api/v3/episode/${epId}`);
		const fileId = num(get(epR.json, 'episodeFileId'));
		if (fileId && fileId > 0) {
			await callUpstream('sonarr', `/api/v3/episodefile/${fileId}`, { method: 'DELETE' });
			replaced++;
		}
		await blocklistLastGrab('sonarr', { episodeId: String(epId) });
	}
	await callUpstream('sonarr', '/api/v3/command', {
		method: 'POST',
		body: { name: 'EpisodeSearch', episodeIds }
	});
	return { ok: true, replaced };
}
