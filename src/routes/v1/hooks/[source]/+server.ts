// POST /v1/hooks/{radarr|sonarr|prowlarr|jellyseerr|tautulli}?key=SECRET
//
// The media stack posts its webhooks here. We curate + forward to APNs (see hooks.ts). Auth is the
// ?key= query secret (the arr/Jellyseerr can also send it as a header; Plex/SAB can only do query).

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleHook, verifyKey } from '$lib/server/v1/hooks';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params, request, url }) => {
	const key = url.searchParams.get('key') ?? request.headers.get('x-webhook-key');
	if (!verifyKey(key)) return jsonError('unauthorized', 'bad or missing key', 401);

	let body: unknown = {};
	try {
		const ct = request.headers.get('content-type') ?? '';
		if (ct.includes('application/json')) body = await request.json();
		else {
			// tolerate text/form bodies (some agents send JSON as text/plain)
			const raw = await request.text();
			try {
				body = JSON.parse(raw);
			} catch {
				body = { message: raw };
			}
		}
	} catch {
		return jsonError('bad_body', 'unreadable body', 400);
	}

	const result = await handleHook(params.source, body);
	return json(result);
};
