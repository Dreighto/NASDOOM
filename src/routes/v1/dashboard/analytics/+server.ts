// GET /v1/dashboard/analytics — Tautulli-powered watch stats for the analytics surface.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getHomeStats, getPlayHistory, getUserStats, getInactiveUsers } from '$lib/api/tautulli';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async () => {
	try {
		const [stats, history, users, inactive] = await Promise.allSettled([
			getHomeStats(),
			getPlayHistory({ limit: 30 }),
			getUserStats(),
			getInactiveUsers(30)
		]);

		return json({
			generatedAt: new Date().toISOString(),
			stats: stats.status === 'fulfilled' ? stats.value : null,
			history: history.status === 'fulfilled' ? history.value : [],
			users: users.status === 'fulfilled' ? users.value : [],
			inactive: inactive.status === 'fulfilled' ? inactive.value : []
		});
	} catch (e) {
		return jsonError('analytics_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
