// GET /v1/discover — trending + popular movies/TV to add, for the Home discover feed

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDiscover } from '$lib/server/v1/discover';

export const GET: RequestHandler = async () => {
	return json(await getDiscover());
};
