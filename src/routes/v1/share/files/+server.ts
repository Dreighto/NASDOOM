// GET    /v1/share/files          — list what's in the shared folder
// DELETE /v1/share/files {name}    — remove an item from the shared folder

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listShared, removeShared } from '$lib/server/v1/share';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async () => {
	return json({ items: await listShared() });
};

export const DELETE: RequestHandler = async ({ request }) => {
	let body: { name?: string };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (!body.name) return jsonError('name_required', 'a file name is required', 400);
	const res = await removeShared(body.name);
	if (!res.ok) return jsonError('remove_failed', res.error ?? 'could not remove', 502);
	return json({ ok: true });
};
