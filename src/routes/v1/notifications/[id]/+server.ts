// DELETE /v1/notifications/[id] — dismiss a single Gotify message.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteNotification } from '$lib/server/v1/notifications';
import { jsonError } from '$lib/server/v1/envelope';

export const DELETE: RequestHandler = async ({ params }) => {
	const id = Number(params.id);
	if (!Number.isFinite(id)) return jsonError('bad_id', 'id must be numeric', 400);
	return json(await deleteNotification(id));
};
