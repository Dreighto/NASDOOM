// POST /v1/push/activity  { kind: 'update'|'start', token }  — store the Live Activity push token
// so the BFF can update/end the Dynamic Island when the app is closed. token=null clears it.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { registerActivityToken } from '$lib/server/v1/apns';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let body: { kind?: string; token?: string | null };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	const kind = body.kind === 'start' ? 'start' : 'update';
	registerActivityToken(kind, body.token ?? null);
	return json({ ok: true });
};
