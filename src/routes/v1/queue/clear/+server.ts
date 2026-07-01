// POST /v1/queue/clear — cancel ALL active downloads (SAB queue + arr import lanes)

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { clearAll } from '$lib/server/v1/queueCommands';

export const POST: RequestHandler = async () => {
	const res = await clearAll();
	return json(res, { status: res.ok ? 200 : 502 });
};
