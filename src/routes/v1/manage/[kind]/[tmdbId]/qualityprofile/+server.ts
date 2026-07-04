// POST /v1/manage/{movie|tv}/{tmdbId}/qualityprofile  body { qualityProfileId } — switch the title's profile
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { setQualityProfile } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params, request }) => {
	if (params.kind !== 'movie' && params.kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	const tmdbId = Number(params.tmdbId);
	if (!Number.isInteger(tmdbId)) return jsonError('bad_id', 'tmdbId must be an integer', 400);
	let body: { qualityProfileId?: number };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	if (!Number.isInteger(body.qualityProfileId))
		return jsonError('missing_profile', 'qualityProfileId is required', 400);
	const res = await setQualityProfile(params.kind, tmdbId, body.qualityProfileId as number);
	return json(res, { status: res.ok ? 200 : 502 });
};
