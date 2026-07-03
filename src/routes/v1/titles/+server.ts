// GET /v1/titles — the operator's owned titles (movie + tv/anime) as a lightweight dictionary the
// app caches on-device for INSTANT, offline fuzzy autocomplete (Phase 3b). Tiny payload: just
// {title, tmdbId, kind}. Reuses the same cached dictionary the query-correction layer builds.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ownedTitles } from '$lib/server/v1/titleIndex';

export const GET: RequestHandler = async () => {
	const entries = await ownedTitles();
	const titles = entries.map((e) => ({ title: e.title, tmdbId: e.tmdbId, kind: e.kind }));
	return json({ titles });
};
