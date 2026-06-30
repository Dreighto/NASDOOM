// NASDOOM BFF — TITLE detail (rich metadata for the tap-a-poster detail view).
//
// Aggregates Jellyseerr's /api/v1/{movie|tv}/{tmdbId} (full TMDB metadata + Plex mediaInfo)
// into one normalized detail object, plus an authoritative `managed` check against the arr.
// Powers the iOS TitleDetailView opened from any poster.

import { callUpstream } from './upstream';

const POSTER = 'https://image.tmdb.org/t/p/w500';
const BACKDROP = 'https://image.tmdb.org/t/p/w780';
const PROFILE = 'https://image.tmdb.org/t/p/w185';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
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
	presence: { inLibrary: boolean; managed: boolean };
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

	// authoritative managed check against the arr (mediaInfo's externalServiceId is unreliable)
	let managed = false;
	if (kind === 'movie') {
		const ex = await callUpstream('radarr', '/api/v3/movie', { query: { tmdbId: String(tmdbId) } });
		managed = ex.ok && Array.isArray(ex.json) && ex.json.length > 0;
	} else if (tvdb) {
		const ex = await callUpstream('sonarr', '/api/v3/series', { query: { tvdbId: String(tvdb) } });
		managed = ex.ok && Array.isArray(ex.json) && ex.json.length > 0;
	}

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
		presence: { inLibrary: mediaStatus === 4 || mediaStatus === 5, managed },
		plexRatingKey: str(get(mediaInfo, 'ratingKey')),
		// native app deep link (opens Plex on the tailnet); web link kept only as a fallback
		plexUrl: plexDeepLink,
		plexWebUrl: str(get(mediaInfo, 'mediaUrl'))
	};
}
