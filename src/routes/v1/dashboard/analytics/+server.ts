// GET /v1/dashboard/analytics — Tautulli-powered watch stats for the analytics surface.
//
// Calls callUpstream() directly rather than the src/lib/api/tautulli.ts helpers — those use a
// relative-path `fetch('/api/tautulli/...')` designed for the browser-facing passthrough proxy,
// which has no origin to resolve against from a server route's bare global fetch. Confirmed live:
// all 4 calls failed silently through Promise.allSettled, returning an all-empty response despite
// Tautulli itself having 24k+ history rows.
//
// Reshapes Tautulli's raw snake_case fields into camelCase, matching every other v1 route in this
// BFF (queue.ts, title.ts, ...) — the iOS client's JSONDecoder has no snake_case conversion
// strategy, so passing raw upstream field names through silently decodes everything to nil instead
// of erroring (caught live: build 96 shipped a version that did exactly this).
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { callUpstream } from '$lib/server/v1/upstream';
import { get, num, numOrUndef, str } from '$lib/server/v1/_util';
import { jsonError } from '$lib/server/v1/envelope';

interface TautulliEnvelope<T> {
	response: { result: string; data: T };
}

async function tautulliCmd<T>(cmd: string, extra: Record<string, string> = {}): Promise<T | null> {
	const r = await callUpstream('tautulli', '/api/v2', { query: { cmd, output: 'json', ...extra } });
	if (!r.ok || !r.json) return null;
	const env = r.json as TautulliEnvelope<T>;
	return env.response?.result === 'success' ? env.response.data : null;
}

function shapeStat(s: unknown) {
	return {
		statId: str(get(s, 'stat_id')),
		title: str(get(s, 'stat_title')),
		rows: (Array.isArray(get(s, 'rows')) ? (get(s, 'rows') as unknown[]) : []).map((r) => ({
			title: str(get(r, 'title')),
			totalPlays: numOrUndef(get(r, 'total_plays')),
			totalDuration: str(get(r, 'total_duration')),
			usersWatched: numOrUndef(get(r, 'users_watched'))
		}))
	};
}

function shapeHistoryItem(h: unknown) {
	return {
		id: numOrUndef(get(h, 'id')),
		date: numOrUndef(get(h, 'date')),
		friendlyName: str(get(h, 'friendly_name')),
		fullTitle: str(get(h, 'full_title')),
		title: str(get(h, 'title')),
		userName: str(get(h, 'user')),
		platform: str(get(h, 'platform')),
		player: str(get(h, 'player')),
		quality: undefined as string | undefined, // Tautulli history has no direct quality field
		transcodeDecision: str(get(h, 'transcode_decision')),
		// Session length in seconds and percent-of-runtime watched — the actual per-item metrics
		// the recent-activity bar chart needs. Both exist on the raw Tautulli get_history row but
		// were never read here, so every bar rendered at a hardcoded constant width (LOS/NAS
		// analytics bug, fixed alongside the iOS bar-width calculation).
		durationSeconds: numOrUndef(get(h, 'duration')),
		percentComplete: numOrUndef(get(h, 'percent_complete'))
	};
}

function shapeUser(u: unknown) {
	return {
		user: str(get(u, 'username')),
		userId: numOrUndef(get(u, 'user_id')),
		totalPlays: numOrUndef(get(u, 'plays')),
		totalDuration: str(get(u, 'duration')),
		lastSeen: numOrUndef(get(u, 'last_seen')),
		daysSinceLastSeen: numOrUndef(get(u, 'days_since_last_seen')),
		thumb: str(get(u, 'thumb')),
		friendlyName: str(get(u, 'friendly_name'))
	};
}

export const GET: RequestHandler = async () => {
	try {
		const [statsData, historyData, usersData] = await Promise.all([
			tautulliCmd<unknown[]>('get_home_stats'),
			tautulliCmd<{ data: unknown[] }>('get_history', { length: '30' }),
			tautulliCmd<{ data: unknown[] }>('get_users_table')
		]);

		const users = (usersData?.data ?? []).map(shapeUser);
		const inactive = users.filter((u) => num(u.daysSinceLastSeen) > 30);

		return json({
			generatedAt: new Date().toISOString(),
			stats: (statsData ?? []).map(shapeStat),
			history: (historyData?.data ?? []).map(shapeHistoryItem),
			users,
			inactive
		});
	} catch (e) {
		return jsonError('analytics_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
