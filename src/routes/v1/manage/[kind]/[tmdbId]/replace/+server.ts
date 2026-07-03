// POST /v1/manage/{movie|tv}/{tmdbId}/replace  body { episodeIds?: number[], seasonNumber?: number }
// The plain-language "this release is bad, get me a better one" action: deletes the current file,
// blocklists the release that produced it (so it's never re-grabbed), and searches for a fresh one.
// Movie = whole movie; TV = the given episodeIds, or every episode in seasonNumber that has a file.
// Destructive (arr file-delete only, never raw Plex) — the app gates it behind a confirm.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { replaceRelease } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params, request }) => {
	if (params.kind !== 'movie' && params.kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	const tmdbId = Number(params.tmdbId);
	if (!Number.isInteger(tmdbId)) return jsonError('bad_id', 'tmdbId must be an integer', 400);
	let body: { episodeIds?: number[]; seasonNumber?: number } = {};
	try {
		body = await request.json();
	} catch {
		/* empty body = movie / whole-title replace */
	}
	const res = await replaceRelease(params.kind, tmdbId, {
		episodeIds: Array.isArray(body.episodeIds) ? body.episodeIds : undefined,
		seasonNumber: typeof body.seasonNumber === 'number' ? body.seasonNumber : undefined
	});
	return json(res, { status: res.ok ? 200 : 502 });
};
