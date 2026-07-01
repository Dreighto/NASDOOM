// GET  /v1/share/friends       — list friend accounts on the portal
// POST /v1/share/friends {name} — create a download-only friend account → { username, password }

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listFriends, addFriend } from '$lib/server/v1/share';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async () => {
	return json({ friends: await listFriends() });
};

export const POST: RequestHandler = async ({ request }) => {
	let body: { name?: string };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (!body.name || !body.name.trim())
		return jsonError('name_required', 'a friend name is required', 400);
	const res = await addFriend(body.name);
	if ('error' in res) return jsonError('create_failed', res.error, 502);
	return json(res); // { username, password }
};
