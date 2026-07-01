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

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

type Service = 'radarr' | 'sonarr';

export interface AddOpts {
	kind: 'movie' | 'tv';
	tmdbId?: number;
	tvdbId?: number;
	qualityProfileId?: number;
	rootFolderPath?: string;
	monitored?: boolean;
	searchNow?: boolean;
}

export interface AddResult {
	ok: boolean;
	key?: string;
	managed?: boolean;
	arrId?: number;
	searchTriggered?: boolean;
	error?: string;
	status?: number;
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
}
/** Quality profiles the user can pick from when adding, plus the recommended default. */
export async function getProfiles(
	kind: 'movie' | 'tv'
): Promise<{ profiles: QualityProfileOption[]; defaultId?: number }> {
	const service: Service = kind === 'tv' ? 'sonarr' : 'radarr';
	const r = await callUpstream(service, '/api/v3/qualityprofile');
	if (!r.ok || !Array.isArray(r.json)) return { profiles: [] };
	const profiles = (r.json as unknown[])
		.map((p) => ({ id: num(get(p, 'id')) ?? 0, name: profileName(p) }))
		.filter((p) => p.id && p.name);
	const defaults = await arrDefaults(service);
	return {
		profiles,
		defaultId: defaults.qualityProfileId ?? (await defaultQualityProfile(service))
	};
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

	// defer to the regular-instance defaults (Jellyseerr): correct profile + correct root folder
	// (regular TV → /tv, not the first-listed /anime). explicit opts (the picker) still override.
	const defaults = await arrDefaults(service);
	const rootFolderPath =
		opts.rootFolderPath ?? defaults.rootFolderPath ?? (await firstRootFolder(service));
	const qualityProfileId =
		opts.qualityProfileId ?? defaults.qualityProfileId ?? (await defaultQualityProfile(service));
	if (!rootFolderPath || !qualityProfileId) {
		return { ok: false, error: 'no_root_folder_or_profile', status: 500 };
	}

	const monitored = opts.monitored ?? true;
	const search = opts.searchNow ?? false; // never auto-grab unless explicitly asked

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
			: { seasonFolder: true, addOptions: { searchForMissingEpisodes: search, monitor: 'all' } })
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
	return {
		ok: true,
		key,
		managed: true,
		arrId: num(get(r.json, 'id')),
		searchTriggered: search // the 201 is NOT "download done" — the arr searches async
	};
}
