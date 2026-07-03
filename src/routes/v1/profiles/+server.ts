// GET /v1/profiles?kind=movie|tv&tmdbId=NNN — quality profiles to pick from when adding, the
// content-type-aware default, and the READ-ONLY destination folder. tmdbId is optional; when
// supplied it makes the default + folder anime-aware (anime → anime profile + anime folder).

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getProfiles } from '$lib/server/v1/add';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ url }) => {
	const kind = url.searchParams.get('kind');
	if (kind !== 'movie' && kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	const tmdbRaw = url.searchParams.get('tmdbId');
	const tmdbId = tmdbRaw && Number.isFinite(Number(tmdbRaw)) ? Number(tmdbRaw) : undefined;
	return json(await getProfiles(kind, tmdbId));
};
