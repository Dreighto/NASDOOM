// POST /v1/queue/{id}/command — per-item transport.
// Body: { action: 'pause'|'resume'|'cancel'|'priority'|'forceImport', value?: number }
// {id} is the QueueItem.id — a SAB nzo_id, or "sonarr:123"/"radarr:456" for an import-lane item.
// forceImport is import-lane only — bypasses the arr's own rejection (e.g. a quality-upgrade
// rejection) at the operator's explicit request.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { itemCommand } from '$lib/server/v1/queueCommands';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request, params }) => {
	let body: { action?: string; value?: number };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (!body.action) return jsonError('missing_action', 'action is required', 400);
	const result = await itemCommand(params.id, body.action, body.value);
	return json(result, { status: result.ok ? 200 : 422 });
};
