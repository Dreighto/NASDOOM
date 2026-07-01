// GET /v1/profiles?kind=movie|tv — quality profiles to pick from when adding + the default

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getProfiles } from '$lib/server/v1/add';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ url }) => {
	const kind = url.searchParams.get('kind');
	if (kind !== 'movie' && kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	return json(await getProfiles(kind));
};
