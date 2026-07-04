// GET /v1/discover/genres?kind=movie|tv — image-backed genre tiles
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getGenres } from '$lib/server/v1/discover';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ url }) => {
	const kind = url.searchParams.get('kind');
	if (kind !== 'movie' && kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	return json({ genres: await getGenres(kind) });
};
