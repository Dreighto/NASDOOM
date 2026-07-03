// POST /v1/push/test  { title?, body? }  — send a test alert to all registered devices.
// Verification hook for the APNs pipeline.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { sendAlertToAll, apnsConfigured } from '$lib/server/v1/apns';

export const POST: RequestHandler = async ({ request }) => {
	let body: { title?: string; body?: string } = {};
	try {
		body = await request.json();
	} catch {
		/* empty body ok */
	}
	if (!apnsConfigured()) return json({ ok: false, reason: 'apns_not_configured' });
	const r = await sendAlertToAll({
		title: body.title ?? 'NASDOOM',
		body: body.body ?? 'Push is working ✅'
	});
	return json({ ok: true, ...r });
};
