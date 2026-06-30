// POST /v1/requests/{id}/{approve|decline}
//
// One-tap approve (drives Radarr/Sonarr via Jellyseerr) or decline. Approving a requested
// title is the add path for friend requests — so OMNI's /add 409s a requested title and
// points here (anti-double-drive).

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actOnRequest } from '$lib/server/v1/requests';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params }) => {
	const id = Number(params.id);
	if (!Number.isFinite(id)) return jsonError('bad_id', 'id must be numeric', 400);
	if (params.action !== 'approve' && params.action !== 'decline') {
		return jsonError('bad_action', "action must be 'approve' or 'decline'", 400);
	}
	const result = await actOnRequest(id, params.action);
	// guard against status 0 (transport failure) — `?? 502` would not catch it and json()
	// would throw RangeError on an out-of-range Response status
	const httpStatus = result.ok ? 200 : result.status && result.status >= 400 ? result.status : 502;
	return json(result, { status: httpStatus });
};
