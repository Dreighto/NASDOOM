// POST /v1/omni/add — add a Title to Radarr/Sonarr (monitor + optional auto-grab).
// Body: { kind:'movie'|'tv', tmdbId?, tvdbId?, qualityProfileId?, monitored?, searchNow? }
// The folder is NOT accepted from the client — it always follows content type (anime→anime
// folder) in addTitle. Only the quality PROFILE is user-overridable.
// 409 if already managed (don't double-drive). 201-from-arr is NOT "download done" — the
// arr searches async; searchTriggered reports whether we asked it to.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { addTitle, type AddOpts } from '$lib/server/v1/add';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let raw: Record<string, unknown>;
	try {
		raw = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (raw.kind !== 'movie' && raw.kind !== 'tv') {
		return jsonError('bad_kind', "kind must be 'movie' or 'tv'", 400);
	}

	// strict coercion: never let a string 'false' / non-numeric id slip through and trigger a grab.
	// Ids are always positive, so null/0/negative all mean "not provided" — critically, Number(null)
	// is 0 (finite!), so a client sending qualityProfileId:null (an unset override) would otherwise
	// coerce to 0 and, via `opts.qualityProfileId ?? ...` in addTitle (?? keeps 0), wrongly resolve
	// the profile to 0 → no_root_folder_or_profile. Guard null/empty and require > 0.
	const numOrUndef = (v: unknown): number | undefined => {
		if (v === null || v === undefined || v === '') return undefined;
		const n = Number(v);
		return Number.isFinite(n) && n > 0 ? n : undefined;
	};
	const opts: AddOpts = {
		kind: raw.kind,
		tmdbId: numOrUndef(raw.tmdbId),
		tvdbId: numOrUndef(raw.tvdbId),
		qualityProfileId: numOrUndef(raw.qualityProfileId),
		// rootFolderPath is intentionally NOT read — folder always follows content type (see addTitle)
		monitored: raw.monitored === undefined ? true : raw.monitored === true, // default true; strict otherwise
		searchNow: raw.searchNow === true, // download trigger: ONLY on explicit boolean true, never a loose value
		gated: raw.gated === true, // force-hold for approval (helper bot friend requests)
		requestedBy: typeof raw.requestedBy === 'string' ? raw.requestedBy.slice(0, 80) : undefined
	};

	const result = await addTitle(opts);
	// clamp non-HTTP statuses: addTitle returns status 0 on upstream transport failure, and
	// `?? 422` would not catch 0, making json() throw RangeError (status must be 200-599)
	const httpStatus = result.ok ? 200 : result.status && result.status >= 400 ? result.status : 502;
	return json(result, { status: httpStatus });
};
