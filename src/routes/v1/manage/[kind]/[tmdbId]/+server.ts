// GET /v1/manage/{movie|tv}/{tmdbId} — current library item + its file(s) with audio/lang diagnostic
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getManaged } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ params }) => {
	if (params.kind !== 'movie' && params.kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	const tmdbId = Number(params.tmdbId);
	if (!Number.isInteger(tmdbId)) return jsonError('bad_id', 'tmdbId must be an integer', 400);
	const item = await getManaged(params.kind, tmdbId);
	if (!item) return jsonError('not_managed', 'not in library (or TV not yet supported)', 404);
	return json(item);
};
