// POST /v1/omni/add — add a Title to Radarr/Sonarr (monitor + optional auto-grab).
// Body: { kind:'movie'|'tv', tmdbId?, tvdbId?, qualityProfileId?, rootFolderPath?, monitored?, searchNow? }
// 409 if already managed (don't double-drive). 201-from-arr is NOT "download done" — the
// arr searches async; searchTriggered reports whether we asked it to.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { addTitle, type AddOpts } from '$lib/server/v1/add';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let body: AddOpts;
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (body.kind !== 'movie' && body.kind !== 'tv') {
		return jsonError('bad_kind', "kind must be 'movie' or 'tv'", 400);
	}
	const result = await addTitle(body);
	return json(result, { status: result.ok ? 200 : (result.status ?? 422) });
};
