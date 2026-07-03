// POST /v1/push/register  { deviceId, token }  — store a device's APNs token for alert push.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { registerDeviceToken, apnsConfigured } from '$lib/server/v1/apns';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let body: { deviceId?: string; token?: string };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	if (!body.deviceId || !body.token)
		return jsonError('missing', 'deviceId and token required', 400);
	registerDeviceToken(body.deviceId, body.token);
	return json({ ok: true, configured: apnsConfigured() });
};
