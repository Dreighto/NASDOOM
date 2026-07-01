// DELETE /v1/share/friends/{id} — remove (revoke) a friend account

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { removeFriend } from '$lib/server/v1/share';
import { jsonError } from '$lib/server/v1/envelope';

export const DELETE: RequestHandler = async ({ params }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0)
		return jsonError('bad_id', 'id must be a positive integer', 400);
	const res = await removeFriend(id);
	if (!res.ok)
		return jsonError(
			'remove_failed',
			res.error ?? 'could not remove',
			res.error === 'protected' ? 403 : 502
		);
	return json({ ok: true });
};
