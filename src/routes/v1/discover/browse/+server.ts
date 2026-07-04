// GET /v1/discover/browse?kind=movie|tv&genre=N&sort=popularity.desc&page=N — infinite genre grid
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { browse } from '$lib/server/v1/discover';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ url }) => {
	const kind = url.searchParams.get('kind');
	if (kind !== 'movie' && kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	const genreRaw = url.searchParams.get('genre');
	const pageRaw = url.searchParams.get('page');
	return json(
		await browse(kind, {
			genre: genreRaw && Number.isFinite(Number(genreRaw)) ? Number(genreRaw) : undefined,
			sortBy: url.searchParams.get('sort') ?? undefined,
			page: pageRaw && Number.isFinite(Number(pageRaw)) ? Number(pageRaw) : 1
		})
	);
};
