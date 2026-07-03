// GET /v1/discover/trending?page=N — paginated trending (uncapped)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getTrending } from '$lib/server/v1/discover';

export const GET: RequestHandler = async ({ url }) => {
	const p = url.searchParams.get('page');
	return json(await getTrending(p && Number.isFinite(Number(p)) ? Number(p) : 1));
};
