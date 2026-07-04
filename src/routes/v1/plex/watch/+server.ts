// POST /v1/plex/watch  body { ratingKey, watched } — mark watched/unwatched (safe scrobble).
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { setWatched } from '$lib/server/v1/plexMedia';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let body: { ratingKey?: string; watched?: boolean };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	if (typeof body.ratingKey !== 'string')
		return jsonError('missing_key', 'ratingKey required', 400);
	if (typeof body.watched !== 'boolean')
		return jsonError('missing_watched', 'watched (boolean) required', 400);
	const res = await setWatched(body.ratingKey, body.watched);
	return json(res, { status: res.ok ? 200 : 502 });
};
