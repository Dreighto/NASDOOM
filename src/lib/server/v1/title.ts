// NASDOOM BFF — TITLE detail (rich metadata for the tap-a-poster detail view).
//
// Aggregates Jellyseerr's /api/v1/{movie|tv}/{tmdbId} (full TMDB metadata + Plex mediaInfo)
// into one normalized detail object, plus an authoritative `managed` check against the arr.
// Powers the iOS TitleDetailView opened from any poster.

import { callUpstream } from './upstream';
import { get, numOrUndef as num, str } from './_util';
import { overlayArrPresence } from './discover';

const POSTER = 'https://image.tmdb.org/t/p/w500';
const BACKDROP = 'https://image.tmdb.org/t/p/w780';
const PROFILE = 'https://image.tmdb.org/t/p/w185';

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const yearOf = (d: unknown): number | undefined => {
	const s = str(d);
	return s && s.length >= 4 ? num(s.slice(0, 4)) : undefined;
};
const img = (base: string, p: unknown): string | undefined => {
	const s = str(p);
	return s ? `${base}${s}` : undefined;
};

export interface CastMember {
	name: string;
	character?: string;
	profile?: string;
}

/** Aggregated critic scores (Jellyseerr /ratingscombined → RT + IMDb). Best-effort, may be partial. */
export interface TitleRatings {
	rtCritics?: number; // Rotten Tomatoes critics %, 0-100
	rtAudience?: number; // Rotten Tomatoes audience %, 0-100
	rtCertified?: boolean; // "Certified Fresh"
	imdb?: number; // IMDb score, 0-10
	imdbUrl?: string;
	rtUrl?: string;
}

/** A lightweight related-title card for the "More like this" rail. Same identity contract as OMNI. */
export interface RelatedCard {
	kind: 'movie' | 'tv';
	tmdbId: number;
	title: string;
	year?: number;
	poster?: string;
	inLibrary: boolean;
	managed: boolean; // requested/monitored but not yet downloaded
}

function relatedFrom(r: unknown): RelatedCard | null {
	const mt = str(get(r, 'mediaType'));
	if (mt !== 'movie' && mt !== 'tv') return null;
	const id = num(get(r, 'id'));
	if (!id) return null;
	const status = num(get(get(r, 'mediaInfo'), 'status'));
	return {
		kind: mt,
		tmdbId: id,
		title: str(get(r, 'title')) ?? str(get(r, 'name')) ?? `#${id}`,
		year: yearOf(get(r, 'releaseDate')) ?? yearOf(get(r, 'firstAirDate')),
		poster: img(POSTER, get(r, 'posterPath')),
		inLibrary: status === 4 || status === 5,
		managed: status === 2 || status === 3
	};
}

async function fetchRatings(
	kind: 'movie' | 'tv',
	tmdbId: number
): Promise<TitleRatings | undefined> {
	const r = await callUpstream('jellyseerr', `/api/v1/${kind}/${tmdbId}/ratingscombined`, {
		timeoutMs: 5000
	});
	if (!r.ok || !r.json) return undefined;
	const rt = get(r.json, 'rt');
	const imdb = get(r.json, 'imdb');
	const out: TitleRatings = {
		rtCritics: num(get(rt, 'criticsScore')),
		rtAudience: num(get(rt, 'audienceScore')),
		rtCertified: str(get(rt, 'criticsRating'))?.toLowerCase().includes('certified') || undefined,
		imdb: num(get(imdb, 'criticsScore')),
		imdbUrl: str(get(imdb, 'url')),
		rtUrl: str(get(rt, 'url'))
	};
	// return undefined if we got nothing usable
	if (out.rtCritics == null && out.rtAudience == null && out.imdb == null) return undefined;
	return out;
}

async function fetchRelated(kind: 'movie' | 'tv', tmdbId: number): Promise<RelatedCard[]> {
	// recommendations first (more relevant); fall back to similar if empty
	for (const kindPath of ['recommendations', 'similar']) {
		const r = await callUpstream('jellyseerr', `/api/v1/${kind}/${tmdbId}/${kindPath}`, {
			timeoutMs: 5000
		});
		if (!r.ok) continue;
		const cards = arr(get(r.json, 'results'))
			.map(relatedFrom)
			.filter((c): c is RelatedCard => c !== null)
			.slice(0, 18);
		if (cards.length) return overlayArrPresence(cards);
	}
	return [];
}

/** Why a managed title has no playable file — surfaced directly instead of a flat "missing" state.
 *  'partial' is series-only (some but not all aired/monitored episodes have files). */
export interface FileStatus {
	state: 'present' | 'partial' | 'notYetReleased' | 'neverDownloaded' | 'deleted' | 'notManaged';
	/** ISO date of the file-deleted event, only set when state === 'deleted' */
	deletedAt?: string;
	monitored?: boolean;
}

export interface TitleDetail {
	key: string;
	kind: 'movie' | 'tv';
	tmdbId: number;
	title: string;
	year?: number;
	tagline?: string;
	overview?: string;
	poster?: string;
	backdrop?: string;
	genres: string[];
	runtimeText?: string;
	rating?: number; // TMDB voteAverage 0-10
	status?: string;
	releaseDate?: string;
	seasons?: number;
	episodes?: number;
	cast: CastMember[];
	leadCredit?: string; // director (movie) / creator (tv)
	trailerKey?: string; // YouTube key
	ids: { tmdb: number; imdb?: string; tvdb?: number };
	ratings?: TitleRatings;
	similar: RelatedCard[];
	presence: { inLibrary: boolean; managed: boolean };
	fileStatus?: FileStatus;
	plexRatingKey?: string;
	plexUrl?: string; // iOS deep link that opens the specific item (not the Plex home)
	plexWebUrl?: string; // app.plex.tv web fallback
}

function runtimeText(kind: 'movie' | 'tv', d: unknown): string | undefined {
	if (kind === 'movie') {
		const m = num(get(d, 'runtime'));
		if (!m) return undefined;
		const h = Math.floor(m / 60);
		const min = m % 60;
		return h ? `${h}h ${min}m` : `${min}m`;
	}
	const s = num(get(d, 'numberOfSeasons'));
	const e = num(get(d, 'numberOfEpisodes'));
	const parts: string[] = [];
	if (s) parts.push(`${s} season${s === 1 ? '' : 's'}`);
	if (e) parts.push(`${e} episode${e === 1 ? '' : 's'}`);
	return parts.length ? parts.join(' · ') : undefined;
}

function trailer(d: unknown): string | undefined {
	const vids = arr(get(d, 'relatedVideos'));
	const t =
		vids.find((v) => str(get(v, 'type')) === 'Trailer' && str(get(v, 'site')) === 'YouTube') ??
		vids.find((v) => str(get(v, 'site')) === 'YouTube');
	return str(get(t, 'key')) ?? str(get(t, 'url'));
}

function leadCredit(kind: 'movie' | 'tv', d: unknown): string | undefined {
	if (kind === 'tv') {
		const c = arr(get(d, 'createdBy'))[0];
		return str(get(c, 'name'));
	}
	const crew = arr(get(get(d, 'credits'), 'crew'));
	const dir = crew.find((c) => str(get(c, 'job')) === 'Director');
	return str(get(dir, 'name'));
}

export async function getTitle(kind: 'movie' | 'tv', tmdbId: number): Promise<TitleDetail | null> {
	const r = await callUpstream('jellyseerr', `/api/v1/${kind}/${tmdbId}`);
	if (!r.ok || !r.json) return null;
	const d = r.json;

	const ext = get(d, 'externalIds');
	const tvdb = num(get(ext, 'tvdbId'));
	const imdb = str(get(ext, 'imdbId')) ?? str(get(d, 'imdbId'));
	const mediaInfo = get(d, 'mediaInfo');
	const mediaStatus = num(get(mediaInfo, 'status'));

	// authoritative managed check against the arr (mediaInfo's externalServiceId is unreliable),
	// run alongside the best-effort ratings + related-titles enrichment so the detail loads in one hop.
	// Also resolves WHY a managed-but-fileless title has nothing playable, instead of a flat "missing"
	// state — the app was showing zero distinction between "not out yet", "never grabbed", and "we had
	// this and it was deleted" (found via a real 9-movie bulk-deletion incident that went unnoticed for
	// 5 months because nothing surfaced it).
	const managedCheck = async (): Promise<{ managed: boolean; fileStatus?: FileStatus }> => {
		if (kind === 'movie') {
			const ex = await callUpstream('radarr', '/api/v3/movie', {
				query: { tmdbId: String(tmdbId) }
			});
			const rec = ex.ok && Array.isArray(ex.json) ? ex.json[0] : undefined;
			if (!rec) return { managed: false };
			const hasFile = Boolean(get(rec, 'hasFile'));
			const monitored = Boolean(get(rec, 'monitored'));
			if (hasFile) return { managed: true, fileStatus: { state: 'present', monitored } };
			const status = str(get(rec, 'status'));
			if (status !== 'released') {
				return { managed: true, fileStatus: { state: 'notYetReleased', monitored } };
			}
			const movieId = num(get(rec, 'id'));
			const hist = movieId
				? await callUpstream('radarr', '/api/v3/history/movie', {
						query: { movieId: String(movieId), eventType: '6' } // 6 = movieFileDeleted
					})
				: undefined;
			const deletedAt = Array.isArray(hist?.json) ? str(get(hist.json[0], 'date')) : undefined;
			return {
				managed: true,
				fileStatus: deletedAt
					? { state: 'deleted', deletedAt, monitored }
					: { state: 'neverDownloaded', monitored }
			};
		} else if (tvdb) {
			const ex = await callUpstream('sonarr', '/api/v3/series', {
				query: { tvdbId: String(tvdb) }
			});
			const rec = ex.ok && Array.isArray(ex.json) ? ex.json[0] : undefined;
			if (!rec) return { managed: false };
			const monitored = Boolean(get(rec, 'monitored'));
			const stats = get(rec, 'statistics');
			const total = num(get(stats, 'episodeCount')) ?? 0; // aired + monitored episodes
			const withFile = num(get(stats, 'episodeFileCount')) ?? 0;
			// series-level only — no per-episode deleted-history digging (out of scope for v1)
			let state: FileStatus['state'];
			if (total === 0) state = 'notYetReleased';
			else if (withFile === 0) state = 'neverDownloaded';
			else if (withFile < total) state = 'partial';
			else state = 'present';
			return { managed: true, fileStatus: { state, monitored } };
		}
		return { managed: false };
	};
	const [{ managed, fileStatus }, ratings, similar] = await Promise.all([
		managedCheck(),
		fetchRatings(kind, tmdbId),
		fetchRelated(kind, tmdbId)
	]);

	// "Open in Plex" → native app deep link. It opens the Plex iOS app (which reaches the server
	// on the tailnet); on current Plex builds it lands on the app's home rather than the exact item
	// (item deep-linking is unsupported), but it beats the app.plex.tv web link, which depends on
	// the right browser account login and can't reach a tailnet-only server from Plex's cloud.
	const iosPlex = str(get(mediaInfo, 'iOSPlexUrl'));
	const machineId = iosPlex?.match(/server=([a-f0-9]+)/i)?.[1];
	const plexRK = str(get(mediaInfo, 'ratingKey'));
	const plexDeepLink =
		machineId && plexRK
			? `plex://preplay/?metadataKey=/library/metadata/${plexRK}&metadataType=${kind === 'movie' ? 1 : 2}&server=${machineId}`
			: undefined;

	return {
		key: `tmdb:${kind}:${tmdbId}`,
		kind,
		tmdbId,
		title: str(get(d, 'title')) ?? str(get(d, 'name')) ?? `#${tmdbId}`,
		year: yearOf(get(d, 'releaseDate')) ?? yearOf(get(d, 'firstAirDate')),
		tagline: str(get(d, 'tagline')) || undefined,
		overview: str(get(d, 'overview')),
		poster: img(POSTER, get(d, 'posterPath')),
		backdrop: img(BACKDROP, get(d, 'backdropPath')),
		genres: arr(get(d, 'genres'))
			.map((g) => str(get(g, 'name')))
			.filter((x): x is string => !!x),
		runtimeText: runtimeText(kind, d),
		rating: num(get(d, 'voteAverage')),
		status: str(get(d, 'status')),
		releaseDate: str(get(d, 'releaseDate')) ?? str(get(d, 'firstAirDate')),
		seasons: kind === 'tv' ? num(get(d, 'numberOfSeasons')) : undefined,
		episodes: kind === 'tv' ? num(get(d, 'numberOfEpisodes')) : undefined,
		cast: arr(get(get(d, 'credits'), 'cast'))
			.slice(0, 10)
			.map((c) => ({
				name: str(get(c, 'name')) ?? '',
				character: str(get(c, 'character')),
				profile: img(PROFILE, get(c, 'profilePath'))
			}))
			.filter((c) => c.name),
		leadCredit: leadCredit(kind, d),
		trailerKey: trailer(d),
		ids: { tmdb: tmdbId, imdb, tvdb },
		ratings,
		similar,
		presence: { inLibrary: mediaStatus === 4 || mediaStatus === 5, managed },
		fileStatus,
		plexRatingKey: str(get(mediaInfo, 'ratingKey')),
		// native app deep link (opens Plex on the tailnet); web link kept only as a fallback
		plexUrl: plexDeepLink,
		plexWebUrl: str(get(mediaInfo, 'mediaUrl'))
	};
}
