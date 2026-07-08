// GET /v1/dashboard/analytics — Tautulli-powered watch stats for the analytics surface.
//
// Calls callUpstream() directly rather than the src/lib/api/tautulli.ts helpers — those use a
// relative-path `fetch('/api/tautulli/...')` designed for the browser-facing passthrough proxy,
// which has no origin to resolve against from a server route's bare global fetch. Confirmed live:
// all 4 calls failed silently through Promise.allSettled, returning an all-empty response despite
// Tautulli itself having 24k+ history rows. Only the response-shape types are reused from that file.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { callUpstream } from '$lib/server/v1/upstream';
import { jsonError } from '$lib/server/v1/envelope';
import type { TautulliHomeStats, TautulliHistoryItem, TautulliUser } from '$lib/api/tautulli';

interface TautulliEnvelope<T> {
	response: { result: string; data: T };
}

async function tautulliCmd<T>(cmd: string, extra: Record<string, string> = {}): Promise<T | null> {
	const r = await callUpstream('tautulli', '/api/v2', { query: { cmd, output: 'json', ...extra } });
	if (!r.ok || !r.json) return null;
	const env = r.json as TautulliEnvelope<T>;
	return env.response?.result === 'success' ? env.response.data : null;
}

export const GET: RequestHandler = async () => {
	try {
		const [statsData, historyData, usersData] = await Promise.all([
			tautulliCmd<TautulliHomeStats>('get_home_stats'),
			tautulliCmd<{ data: TautulliHistoryItem[] }>('get_history', { length: '30' }),
			tautulliCmd<{ data: TautulliUser[] }>('get_users_table')
		]);

		const users = usersData?.data ?? [];
		const inactive = users.filter((u) => u.days_since_last_seen > 30);

		return json({
			generatedAt: new Date().toISOString(),
			stats: statsData ?? null,
			history: historyData?.data ?? [],
			users,
			inactive
		});
	} catch (e) {
		return jsonError('analytics_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
