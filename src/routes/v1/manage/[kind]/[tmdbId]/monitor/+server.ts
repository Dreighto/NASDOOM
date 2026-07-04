// POST /v1/manage/{movie|tv}/{tmdbId}/monitor  body { monitored } — toggle monitoring
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { setMonitored } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params, request }) => {
	if (params.kind !== 'movie' && params.kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	const tmdbId = Number(params.tmdbId);
	if (!Number.isInteger(tmdbId)) return jsonError('bad_id', 'tmdbId must be an integer', 400);
	let body: { monitored?: boolean };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	if (typeof body.monitored !== 'boolean')
		return jsonError('missing_monitored', 'monitored (boolean) is required', 400);
	const res = await setMonitored(params.kind, tmdbId, body.monitored);
	return json(res, { status: res.ok ? 200 : 502 });
};
