// NASDOOM BFF — OMNI add/grab action (POST /v1/omni/add).
//
// Adds a Title to Radarr/Sonarr (the design's "Monitor + auto-grab"). The grab flows through
// the arr — NOT Prowlarr (no download client) and NOT SAB directly (bypasses import+rename).
// Research pitfalls honored:
//   • double-add guard: if already in the arr, 409 (don't double-drive) — returns the arrId.
//   • POST /movie|/series returns 201 immediately; the actual indexer search is async. We set
//     addOptions.search* so the arr kicks the search itself; we report searchTriggered, and
//     do NOT treat the 201 as "download done".
//   • rootFolderPath + qualityProfileId are resolved from the arr if not supplied.
// searchNow:false + monitored:false adds an inert catalog entry (used for reversible tests).

import { callUpstream } from './upstream';
import { seriesSize, shouldGate, sizeSummary } from './gate';
import { recordGated } from './gated-store';
import { get, numOrUndef as num, str } from './_util';

type Service = 'radarr' | 'sonarr';

export interface AddOpts {
	kind: 'movie' | 'tv';
	tmdbId?: number;
	tvdbId?: number;
	qualityProfileId?: number; // user-overridable; the folder is NOT (always content-type-driven)
	monitored?: boolean;
	searchNow?: boolean;
	gated?: boolean; // force-hold for approval (friend requests) regardless of size
	requestedBy?: string; // who asked (friend display name) — attribution on the approval card
}

export interface AddResult {
	ok: boolean;
	key?: string;
	managed?: boolean;
	arrId?: number;
	searchTriggered?: boolean;
	gated?: boolean; // large series held for the operator's approval (added unmonitored + tagged)
	sizeText?: string; // "5 seasons · 60 episodes" when gated
	error?: string;
	status?: number;
}

const GATED_TAG = 'nd-gated';

/** Ensure the "nd-gated" tag exists on the service and return its id (for held-for-approval series). */
async function gatedTagId(service: Service): Promise<number | undefined> {
	const r = await callUpstream(service, '/api/v3/tag');
	if (r.ok && Array.isArray(r.json)) {
		const existing = r.json.find((t) => get(t, 'label') === GATED_TAG);
		if (existing) return num(get(existing, 'id'));
	}
	const c = await callUpstream(service, '/api/v3/tag', {
		method: 'POST',
		body: { label: GATED_TAG }
	});
	return c.ok ? num(get(c.json, 'id')) : undefined;
}

async function firstRootFolder(service: Service): Promise<string | undefined> {
	const r = await callUpstream(service, '/api/v3/rootfolder');
	if (r.ok && Array.isArray(r.json) && r.json.length) return str(get(r.json[0], 'path'));
	return undefined;
}

/**
 * The profile + root folder the operator's REGULAR flow (Jellyseerr → arr) is configured to use for
 * this service — the authoritative "default as it should be in the real instance". This is the smart
 * source: Sonarr lists rootfolders as ['/anime','/tv'], so firstRootFolder() wrongly drops regular TV
 * into /anime; Jellyseerr's default server correctly points at /tv (profile 6 = HD). Falls back to raw
 * arr introspection only if Jellyseerr is unreachable.
 */
async function arrDefaults(
	service: Service
): Promise<{ qualityProfileId?: number; rootFolderPath?: string }> {
	const r = await callUpstream('jellyseerr', `/api/v1/settings/${service}`);
	if (!r.ok || !Array.isArray(r.json)) return {};
	const servers = r.json as unknown[];
	// the default, non-4k server = the regular instance
	const server =
		servers.find((s) => get(s, 'isDefault') === true && get(s, 'is4k') !== true) ??
		servers.find((s) => get(s, 'isDefault') === true) ??
		servers[0];
	return {
		qualityProfileId: num(get(server, 'activeProfileId')),
		rootFolderPath: str(get(server, 'activeDirectory'))
	};
}
const profileName = (p: unknown): string => String(get(p, 'name') ?? '');

async function defaultQualityProfile(service: Service): Promise<number | undefined> {
	const r = await callUpstream(service, '/api/v3/qualityprofile');
	if (!r.ok || !Array.isArray(r.json) || !r.json.length) return undefined;
	const profiles = r.json as unknown[];
	// prefer a sane HD/1080p profile over "Any" (which pulls huge Blu-ray remuxes by default)
	const hd = profiles.find((p) => /\b(hd|1080|720)\b/i.test(profileName(p)));
	const nonAny = profiles.find((p) => !/^\s*any\s*$/i.test(profileName(p)));
	return num(get(hd ?? nonAny ?? profiles[0], 'id'));
}

export interface QualityProfileOption {
	id: number;
	name: string;
	label: string; // human-friendly label ('4K', '1080p / HD', 'Anime (1080p Remux)', 'Any')
}

/** Map a raw arr profile name to a plain label a casual user understands. */
function profileLabel(name: string): string {
	if (/anime/i.test(name)) return /remux/i.test(name) ? 'Anime (1080p Remux)' : 'Anime';
	if (/\b(2160|4k|uhd)\b/i.test(name)) return /remux/i.test(name) ? '4K Remux' : '4K';
	if (/remux/i.test(name)) return '1080p Remux';
	if (/\b(1080|hd)\b/i.test(name)) return '1080p / HD';
	if (/\b720\b/i.test(name)) return '720p';
	if (/^\s*any\s*$/i.test(name)) return 'Any / Best Available';
	return name; // unknown profile → show the raw name
}

/**
 * Quality profiles the user can pick from when adding, plus the recommended default and the
 * READ-ONLY destination folder. Content-type aware: an anime title defaults to the anime profile
 * and its folder is the anime root — so the picker's default + the "Saving to:" line the app shows
 * both reflect where the file will actually land. The folder is display-only; the app can never
 * send it back (addTitle resolves the folder from content type, ignoring any app-supplied path).
 */
export async function getProfiles(
	kind: 'movie' | 'tv',
	tmdbId?: number
): Promise<{ profiles: QualityProfileOption[]; defaultId?: number; folder?: string }> {
	const service: Service = kind === 'tv' ? 'sonarr' : 'radarr';
	const r = await callUpstream(service, '/api/v3/qualityprofile');
	if (!r.ok || !Array.isArray(r.json)) return { profiles: [] };
	const profiles = (r.json as unknown[])
		.map((p) => {
			const name = profileName(p);
			return { id: num(get(p, 'id')) ?? 0, name, label: profileLabel(name) };
		})
		.filter((p) => p.id && p.name);

	// content-type routing decides BOTH the default profile and the folder the user sees.
	// This is a read-only PREVIEW (profile picker) — degrade to the regular default on an
	// unreachable anime check rather than failing the whole picker; the real add still fails loud.
	const anime = await isAnimeTitle(kind, tmdbId).catch(() => false);
	const regular = await arrDefaults(service);
	const dest = anime ? await animeDestination(service) : regular;
	const defaultId =
		dest.qualityProfileId ?? regular.qualityProfileId ?? (await defaultQualityProfile(service));
	const folder = dest.rootFolderPath ?? regular.rootFolderPath;
	return { profiles, defaultId, folder };
}

/** Thrown when the anime check can't get metadata at all — the WRITE path must fail loud rather
 * than proceed with a guessed content type. */
class AnimeCheckUnavailable extends Error {}

/** Anime = Animation genre (16) + Japanese origin (lang `ja` or `JP`) — excludes Western cartoons.
 * Retries once on an upstream blip; if the metadata is STILL unreachable, throws instead of
 * silently answering "not anime" — a silent wrong answer misroutes a real anime into /tv with the
 * wrong profile and episode numbering, and nothing downstream catches it. A loud, retryable add
 * failure is strictly better (if Jellyseerr is genuinely down, search is already broken anyway). */
async function isAnimeTitle(kind: 'movie' | 'tv', tmdbId?: number): Promise<boolean> {
	if (!tmdbId) return false;
	const path = `/api/v1/${kind === 'tv' ? 'tv' : 'movie'}/${tmdbId}`;
	let r = await callUpstream('jellyseerr', path);
	if (!r.ok) r = await callUpstream('jellyseerr', path); // one retry covers a transient blip
	if (!r.ok) throw new AnimeCheckUnavailable(`anime check unreachable for ${kind}/${tmdbId}`);
	const genres = get(r.json, 'genres');
	const isAnimation = Array.isArray(genres) && genres.some((g) => num(get(g, 'id')) === 16);
	if (!isAnimation) return false;
	const lang = str(get(r.json, 'originalLanguage'));
	const origin = get(r.json, 'originCountry');
	return lang === 'ja' || (Array.isArray(origin) && origin.map((c) => str(c)).includes('JP'));
}

/** The arr's anime destination: root folder whose path contains "anime" + profile named "anime". */
async function animeDestination(
	service: Service
): Promise<{ qualityProfileId?: number; rootFolderPath?: string }> {
	const [rf, qp] = await Promise.all([
		callUpstream(service, '/api/v3/rootfolder'),
		callUpstream(service, '/api/v3/qualityprofile')
	]);
	const rootFolderPath =
		rf.ok && Array.isArray(rf.json)
			? str(
					get(
						(rf.json as unknown[]).find((r) => /anime/i.test(str(get(r, 'path')) ?? '')),
						'path'
					)
				)
			: undefined;
	const qualityProfileId =
		qp.ok && Array.isArray(qp.json)
			? num(
					get(
						(qp.json as unknown[]).find((p) => /anime/i.test(profileName(p))),
						'id'
					)
				)
			: undefined;
	return { qualityProfileId, rootFolderPath };
}

export async function addTitle(opts: AddOpts): Promise<AddResult> {
	const service: Service = opts.kind === 'tv' ? 'sonarr' : 'radarr';

	// validate the required id FIRST — a missing id must be a clean 400, never a 500 after
	// burning two upstream calls resolving root folder + profile
	if (opts.kind === 'movie' && !opts.tmdbId)
		return { ok: false, error: 'tmdbId_required', status: 400 };
	// TV: accept EITHER id — OMNI discover results are often tmdb-only; we resolve tvdb below.
	if (opts.kind === 'tv' && !opts.tvdbId && !opts.tmdbId)
		return { ok: false, error: 'id_required', status: 400 };

	// movie double-add guard — never drive a title that's already managed (by tmdbId, cheap)
	if (opts.kind === 'movie' && opts.tmdbId) {
		const ex = await callUpstream('radarr', '/api/v3/movie', {
			query: { tmdbId: String(opts.tmdbId) }
		});
		if (ex.ok && Array.isArray(ex.json) && ex.json.length) {
			return {
				ok: false,
				error: 'already_managed',
				status: 409,
				managed: true,
				arrId: num(get(ex.json[0], 'id'))
			};
		}
	}
	// (TV double-add guard runs AFTER the lookup, once we know the resolved tvdbId.)

	// Route by content type: anime (Japanese animation) → the arr's anime folder + anime profile;
	// everything else → the regular-instance default from Jellyseerr (regular TV → /tv, not /anime).
	// HARD INVARIANT: the folder ALWAYS follows content type — the app cannot supply rootFolderPath.
	// So "One Piece Film Red in 4K" lands in /anime-movies (profile overridden to 4K, folder still
	// anime). Only the PROFILE is user-overridable (opts.qualityProfileId).
	let anime: boolean;
	try {
		anime = await isAnimeTitle(opts.kind, opts.tmdbId);
	} catch (e) {
		if (e instanceof AnimeCheckUnavailable) {
			// Fail the WRITE loud and retryably — adding with a guessed content type would
			// misroute an anime into /tv (wrong folder + profile + numbering), silently.
			return { ok: false, error: 'anime_check_unavailable', status: 503 };
		}
		throw e;
	}
	const regular = await arrDefaults(service);
	const dest = anime ? await animeDestination(service) : regular;
	const rootFolderPath =
		dest.rootFolderPath ?? regular.rootFolderPath ?? (await firstRootFolder(service));
	const qualityProfileId =
		opts.qualityProfileId ??
		dest.qualityProfileId ??
		regular.qualityProfileId ??
		(await defaultQualityProfile(service));
	if (!rootFolderPath || !qualityProfileId) {
		return { ok: false, error: 'no_root_folder_or_profile', status: 500 };
	}

	// Storage gate: TV multi-season shows are held automatically by size; the helper bot can also
	// FORCE a hold for a friend's request (any title, movie or TV) via opts.gated. Held = added
	// UNMONITORED + tagged `nd-gated` + no search, so nothing grabs until the operator approves.
	let sizeText: string | undefined;
	let sizeGate = false;
	if (opts.kind === 'tv' && opts.tmdbId) {
		const size = await seriesSize(opts.tmdbId);
		if (size && shouldGate('tv', size)) {
			sizeGate = true;
			sizeText = sizeSummary(size);
		}
	}
	const gated = opts.gated === true || sizeGate;
	let gateTagIds: number[] | undefined;
	if (gated) {
		const tid = await gatedTagId(service);
		if (tid !== undefined) gateTagIds = [tid];
	}

	const monitored = gated ? false : (opts.monitored ?? true);
	const search = gated ? false : (opts.searchNow ?? false); // never auto-grab unless explicitly asked

	// The arr POST needs the FULL object (title/images/titleSlug) — a bare {tmdbId} throws a
	// NullReferenceException in FileNameBuilder. So look the title up, then merge add fields.
	// Sonarr's lookup accepts term=tmdb:{id} too, so a tmdb-only TV title resolves fine; the
	// full object it returns carries the tvdbId we then guard + key on.
	const isMovie = opts.kind === 'movie';
	const path = isMovie ? '/api/v3/movie' : '/api/v3/series';
	const lookupPath = isMovie ? '/api/v3/movie/lookup' : '/api/v3/series/lookup';
	const term = isMovie
		? `tmdb:${opts.tmdbId}`
		: opts.tvdbId
			? `tvdb:${opts.tvdbId}`
			: `tmdb:${opts.tmdbId}`;

	const lr = await callUpstream(service, lookupPath, { query: { term } });
	if (!lr.ok || !Array.isArray(lr.json) || !lr.json.length) {
		return { ok: false, error: 'lookup_failed', status: 502 };
	}
	const full = lr.json[0] as Record<string, unknown>;

	// TV double-add guard — now we know the resolved tvdbId (from the lookup or the input)
	if (!isMovie) {
		const resolvedTvdb = num(get(full, 'tvdbId')) ?? opts.tvdbId;
		if (resolvedTvdb) {
			const ex = await callUpstream('sonarr', '/api/v3/series', {
				query: { tvdbId: String(resolvedTvdb) }
			});
			if (ex.ok && Array.isArray(ex.json) && ex.json.length) {
				return {
					ok: false,
					error: 'already_managed',
					status: 409,
					managed: true,
					arrId: num(get(ex.json[0], 'id'))
				};
			}
		}
	}

	const body: Record<string, unknown> = {
		...full,
		qualityProfileId,
		rootFolderPath,
		monitored,
		...(isMovie
			? { minimumAvailability: 'released', addOptions: { searchForMovie: search } }
			: { seasonFolder: true, addOptions: { searchForMissingEpisodes: search, monitor: 'all' } }),
		// anime series use absolute episode numbering — tell Sonarr so parsing/matching is correct
		...(anime && !isMovie ? { seriesType: 'anime' } : {}),
		// gated series carry the nd-gated tag so the approval surface can find + release them
		...(gateTagIds ? { tags: gateTagIds } : {})
	};

	const r = await callUpstream(service, path, { method: 'POST', body });
	if (!r.ok) return { ok: false, error: r.error ?? 'add_failed', status: r.status };
	// key reconciles with the OMNI Title key: movie→tmdb:movie, tv→tmdb:tv (tvdb:tv fallback)
	const tvdbForKey = num(get(full, 'tvdbId')) ?? opts.tvdbId;
	const key = isMovie
		? `tmdb:movie:${opts.tmdbId}`
		: opts.tmdbId
			? `tmdb:tv:${opts.tmdbId}`
			: `tvdb:tv:${tvdbForKey}`;
	const newArrId = num(get(r.json, 'id'));
	// record who asked, so the approval card can attribute a friend's held request
	if (gated && newArrId !== undefined && opts.requestedBy) {
		recordGated(service, newArrId, opts.requestedBy, new Date().toISOString());
	}
	return {
		ok: true,
		key,
		managed: true,
		arrId: newArrId,
		searchTriggered: search, // the 201 is NOT "download done" — the arr searches async
		gated,
		sizeText
	};
}
