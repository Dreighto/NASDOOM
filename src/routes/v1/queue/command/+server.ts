// POST /v1/queue/command — global transport (pause-all / resume-all / speedcap).
// Body: { action: 'pause'|'resume'|'speedcap', value?: number }

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { globalCommand } from '$lib/server/v1/queueCommands';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let body: { action?: string; value?: number; unit?: 'percent' | 'mbps' };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (!body.action) return jsonError('missing_action', 'action is required', 400);
	const result = await globalCommand(body.action, body.value, body.unit);
	return json(result, { status: result.ok ? 200 : 422 });
};
