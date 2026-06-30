// GET /v1/title/{movie|tv}/{tmdbId} — rich metadata for the tap-a-poster detail view.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getTitle } from '$lib/server/v1/title';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ params }) => {
	if (params.kind !== 'movie' && params.kind !== 'tv') {
		return jsonError('bad_kind', "kind must be 'movie' or 'tv'", 400);
	}
	const tmdbId = Number(params.tmdbId);
	if (!Number.isFinite(tmdbId)) return jsonError('bad_id', 'tmdbId must be numeric', 400);
	try {
		const detail = await getTitle(params.kind, tmdbId);
		if (!detail) return jsonError('not_found', 'title not found', 404);
		return json(detail);
	} catch (e) {
		return jsonError('title_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
