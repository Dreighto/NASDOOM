// POST /v1/omni/add — add a Title to Radarr/Sonarr (monitor + optional auto-grab).
// Body: { kind:'movie'|'tv', tmdbId?, tvdbId?, qualityProfileId?, rootFolderPath?, monitored?, searchNow? }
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

	// strict coercion: never let a string 'false' / non-numeric id slip through and trigger a grab
	const numOrUndef = (v: unknown): number | undefined =>
		Number.isFinite(Number(v)) ? Number(v) : undefined;
	const opts: AddOpts = {
		kind: raw.kind,
		tmdbId: numOrUndef(raw.tmdbId),
		tvdbId: numOrUndef(raw.tvdbId),
		qualityProfileId: numOrUndef(raw.qualityProfileId),
		rootFolderPath: typeof raw.rootFolderPath === 'string' ? raw.rootFolderPath : undefined,
		monitored: raw.monitored === undefined ? true : raw.monitored === true, // default true; strict otherwise
		searchNow: raw.searchNow === true // download trigger: ONLY on explicit boolean true, never a loose value
	};

	const result = await addTitle(opts);
	// clamp non-HTTP statuses: addTitle returns status 0 on upstream transport failure, and
	// `?? 422` would not catch 0, making json() throw RangeError (status must be 200-599)
	const httpStatus = result.ok ? 200 : result.status && result.status >= 400 ? result.status : 502;
	return json(result, { status: httpStatus });
};
