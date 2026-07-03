// POST /v1/dashboard/terminate  body { sessionKey, message? } — stop a stream (SAFE: playback only,
// shows the viewer a message, never touches files). The only "destructive-ish" action allowed here.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { terminateSession } from '$lib/server/v1/dashboard';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let body: { sessionKey?: string; message?: string };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	if (typeof body.sessionKey !== 'string' || !body.sessionKey)
		return jsonError('missing_session', 'sessionKey is required', 400);
	const res = await terminateSession(body.sessionKey, body.message);
	return json(res, { status: res.ok ? 200 : 502 });
};
