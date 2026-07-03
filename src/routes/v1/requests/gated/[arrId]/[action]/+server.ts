// POST /v1/requests/gated/{arrId}/{approve|decline}
//
// Release a locally-gated Sonarr series (large multi-season show held for the operator's approval):
// approve → un-tag, monitor all episodes, kick a search; decline → delete the held series.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { releaseGated } from '$lib/server/v1/requests';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params }) => {
	const arrId = Number(params.arrId);
	if (!Number.isFinite(arrId)) return jsonError('bad_id', 'arrId must be numeric', 400);
	if (params.action !== 'approve' && params.action !== 'decline') {
		return jsonError('bad_action', "action must be 'approve' or 'decline'", 400);
	}
	const result = await releaseGated(arrId, params.action);
	return json(result, { status: result.ok ? 200 : 502 });
};
