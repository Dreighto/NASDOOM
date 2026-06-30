// GET /v1/queue — the unified QUEUE snapshot.
//
// Merges SAB downloads + Sonarr/Radarr imports into one normalized list (joined on
// downloadId), with a global summary and per-lane reachability for honest degradation.
// This is the read half of the QUEUE surface; the SSE stream + transport commands build
// on top of getQueue().

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getQueue } from '$lib/server/v1/queue';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async () => {
	try {
		return json(await getQueue());
	} catch (e) {
		return jsonError('queue_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
