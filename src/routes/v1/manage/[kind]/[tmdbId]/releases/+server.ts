// GET /v1/manage/{movie|tv}/{tmdbId}/releases — interactive search (candidate releases to swap to)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchReleases } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ params }) => {
	if (params.kind !== 'movie' && params.kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	const tmdbId = Number(params.tmdbId);
	if (!Number.isInteger(tmdbId)) return jsonError('bad_id', 'tmdbId must be an integer', 400);
	const res = await searchReleases(params.kind, tmdbId);
	if (!res) return jsonError('not_managed', 'not in library (or TV not yet supported)', 404);
	return json(res);
};
