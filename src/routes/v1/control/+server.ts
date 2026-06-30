// GET /v1/control — the operator's status + settings panel in one call.
// Health rollup + Sections for profiles (arr quality profiles + root folders), storage
// (pool free space), and friends (Jellyseerr requesters). Each section degrades on its own.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getControl } from '$lib/server/v1/control';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async () => {
	try {
		return json(await getControl());
	} catch (e) {
		return jsonError('control_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
