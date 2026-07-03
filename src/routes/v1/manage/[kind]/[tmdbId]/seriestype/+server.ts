// POST /v1/manage/tv/{tmdbId}/seriestype  body { seriesType } — 'standard'|'daily'|'anime'
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { setSeriesType } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params, request }) => {
	if (params.kind !== 'tv') return jsonError('bad_kind', 'seriesType is TV-only', 400);
	const tmdbId = Number(params.tmdbId);
	if (!Number.isInteger(tmdbId)) return jsonError('bad_id', 'tmdbId must be an integer', 400);
	let body: { seriesType?: string };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	if (typeof body.seriesType !== 'string')
		return jsonError('missing_series_type', 'seriesType (string) is required', 400);
	const res = await setSeriesType(tmdbId, body.seriesType);
	return json(res, { status: res.ok ? 200 : 502 });
};
