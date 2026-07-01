// GET  /v1/share/friends                 — list friend accounts on the portal
// POST /v1/share/friends {name, upload?}  — create a friend account → { username, password }
//      upload defaults to false (download-only, the original behavior). Set true to let this
//      friend drop new files into /Transfer — they still can't overwrite/delete/browse elsewhere.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listFriends, addFriend } from '$lib/server/v1/share';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async () => {
	return json({ friends: await listFriends() });
};

export const POST: RequestHandler = async ({ request }) => {
	let body: { name?: string; upload?: boolean };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON body', 400);
	}
	if (!body.name || !body.name.trim())
		return jsonError('name_required', 'a friend name is required', 400);
	const res = await addFriend(body.name, body.upload === true);
	if ('error' in res) return jsonError('create_failed', res.error, 502);
	return json(res); // { username, password }
};
