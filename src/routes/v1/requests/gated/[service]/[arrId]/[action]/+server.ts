// POST /v1/requests/gated/{sonarr|radarr}/{arrId}/{approve|decline}
//
// Release a locally-gated arr item (large series or a friend's held request):
// approve → un-tag, monitor, kick a search; decline → delete. Attribution is cleared either way.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { releaseGated } from '$lib/server/v1/requests';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params }) => {
	if (params.service !== 'sonarr' && params.service !== 'radarr') {
		return jsonError('bad_service', "service must be 'sonarr' or 'radarr'", 400);
	}
	const arrId = Number(params.arrId);
	if (!Number.isFinite(arrId)) return jsonError('bad_id', 'arrId must be numeric', 400);
	if (params.action !== 'approve' && params.action !== 'decline') {
		return jsonError('bad_action', "action must be 'approve' or 'decline'", 400);
	}
	const result = await releaseGated(params.service, arrId, params.action);
	return json(result, { status: result.ok ? 200 : 502 });
};
