// GET /v1/notifications — Gotify message history for the notification center.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getNotifications } from '$lib/server/v1/notifications';

export const GET: RequestHandler = async ({ url }) => {
	const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 50));
	return json(await getNotifications(limit));
};
