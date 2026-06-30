// POST /v1/find/grab  body { grabId } — grab a searched release → SABnzbd (addurl)

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { grab } from '$lib/server/v1/find';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let body: { grabId?: string };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (!body.grabId) return jsonError('missing_grabId', 'grabId is required', 400);
	const res = await grab(body.grabId);
	if (!res.ok && res.error === 'expired') {
		return jsonError('expired', 'search expired — search again', 410);
	}
	return json(res, { status: res.ok ? 200 : 502 });
};
