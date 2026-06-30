// GET  /v1/match/{ratingKey}?query=  — candidate matches for a Plex library item (Fix Match)
// POST /v1/match/{ratingKey}  body { guid, name }  — apply the chosen match

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getMatches, applyMatch } from '$lib/server/v1/match';
import { jsonError } from '$lib/server/v1/envelope';

// ratingKey is concatenated into a Plex path — digits only (no traversal/injection)
const validRK = (rk: string) => /^\d+$/.test(rk);

export const GET: RequestHandler = async ({ params, url }) => {
	if (!validRK(params.ratingKey)) return jsonError('bad_id', 'ratingKey must be numeric', 400);
	const query = url.searchParams.get('query') ?? undefined;
	const candidates = await getMatches(params.ratingKey, query);
	if (candidates == null) return jsonError('match_failed', 'could not fetch matches', 502);
	return json({ ratingKey: params.ratingKey, candidates });
};

export const POST: RequestHandler = async ({ params, request }) => {
	if (!validRK(params.ratingKey)) return jsonError('bad_id', 'ratingKey must be numeric', 400);
	let body: { guid?: string; name?: string };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (!body.guid) return jsonError('missing_guid', 'guid is required', 400);
	const ok = await applyMatch(params.ratingKey, body.guid, body.name ?? '');
	return json({ ok, ratingKey: params.ratingKey }, { status: ok ? 200 : 502 });
};
