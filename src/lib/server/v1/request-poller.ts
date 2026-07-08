// NASDOOM BFF — new-request notifier. Polls Jellyseerr for genuinely NEW requests and pings the
// operator, so a friend requesting through the bot always surfaces — independent of Jellyseerr's
// (flaky) webhook. Persists a last-seen request id so it never re-pings or storms on restart.
//
// ALSO polls the locally-gated Sonarr/Radarr queue (friend requests forced via the NAS helper
// bot, held under the `nd-gated` tag — see requests.ts) — this is a SEPARATE approval path from
// Jellyseerr's request queue with its own item identity (arr id, not Jellyseerr request id), and
// until this was added it never pinged the operator at all. A friend requesting through the bot
// would sit invisibly in "needs approval" with zero notification — confirmed live 2026-07-08,
// operator's friend reported requests going unanswered because the operator was never pinged.

import { callUpstream } from './upstream';
import { sendAlertToAll, apnsConfigured } from './apns';
import { get, numOrUndef as num, str } from './_util';
import { listGatedSeries, listGatedMovies } from './requests';
import fs from 'node:fs';
import path from 'node:path';

const STORE = process.env.REQUEST_POLLER_STATE ?? path.resolve('data', 'request-poller.json');
const GATED_STORE =
	process.env.GATED_POLLER_STATE ?? path.resolve('data', 'gated-request-poller.json');
const POLL_MS = 120_000;
const G = globalThis as unknown as { __ndReqPoller?: boolean };

interface GatedPollerState {
	initialized: boolean;
	keys: string[];
}

function loadGatedState(): GatedPollerState {
	try {
		const parsed = JSON.parse(fs.readFileSync(GATED_STORE, 'utf8'));
		return {
			initialized: !!parsed.initialized,
			keys: Array.isArray(parsed.keys) ? parsed.keys : []
		};
	} catch {
		return { initialized: false, keys: [] };
	}
}
function saveGatedState(state: GatedPollerState): void {
	fs.mkdirSync(path.dirname(GATED_STORE), { recursive: true });
	fs.writeFileSync(GATED_STORE, JSON.stringify(state), 'utf8');
}

async function tickGated(): Promise<void> {
	if (!apnsConfigured()) return;
	const [series, movies] = await Promise.all([
		listGatedSeries().catch(() => []),
		listGatedMovies().catch(() => [])
	]);
	const current = [...series, ...movies].filter((r) => r.gatedService && r.gatedArrId != null);
	const currentKeys = current.map((r) => `${r.gatedService}:${r.gatedArrId}`);
	const state = loadGatedState();

	// first run: set the baseline (don't ping the existing backlog)
	if (!state.initialized) {
		saveGatedState({ initialized: true, keys: currentKeys });
		return;
	}

	const seen = new Set(state.keys);
	const fresh = current.filter((r) => !seen.has(`${r.gatedService}:${r.gatedArrId}`));
	for (const item of fresh) {
		await sendAlertToAll({
			title: 'New request',
			body: `${item.title} — ${item.requestedBy}`,
			threadId: 'hub.requests',
			priority: '10',
			interruptionLevel: 'active'
		}).catch((e) =>
			console.error('[req-poller:gated] push failed', e instanceof Error ? e.message : e)
		);
	}
	saveGatedState({ initialized: true, keys: currentKeys });
}

function lastSeen(): number {
	try {
		return JSON.parse(fs.readFileSync(STORE, 'utf8')).lastId ?? 0;
	} catch {
		return 0;
	}
}
function setLastSeen(id: number): void {
	fs.mkdirSync(path.dirname(STORE), { recursive: true });
	fs.writeFileSync(STORE, JSON.stringify({ lastId: id }), 'utf8');
}

async function tick(): Promise<void> {
	if (!apnsConfigured()) return;
	const r = await callUpstream('jellyseerr', '/api/v1/request', {
		query: { take: '15', sort: 'added' }
	});
	if (!r.ok) return;
	const results = get(r.json, 'results');
	if (!Array.isArray(results)) return;

	const ids = results.map((x) => num(get(x, 'id')) ?? 0);
	const maxId = ids.length ? Math.max(...ids) : 0;
	const seen = lastSeen();

	// first run: set the baseline (don't ping the existing backlog)
	if (seen === 0) {
		setLastSeen(maxId);
		return;
	}

	const fresh = results
		.filter((x) => (num(get(x, 'id')) ?? 0) > seen)
		.sort((a, b) => (num(get(a, 'id')) ?? 0) - (num(get(b, 'id')) ?? 0));
	if (!fresh.length) return;

	for (const x of fresh) {
		const media = get(x, 'media');
		const tmdbId = num(get(media, 'tmdbId'));
		const kind = str(get(media, 'mediaType')) === 'tv' ? 'tv' : 'movie';
		const by = str(get(get(x, 'requestedBy'), 'displayName')) ?? 'Someone';
		let title = tmdbId ? `#${tmdbId}` : 'a title';
		if (tmdbId) {
			const meta = await callUpstream('jellyseerr', `/api/v1/${kind}/${tmdbId}`);
			if (meta.ok) title = str(get(meta.json, 'title')) ?? str(get(meta.json, 'name')) ?? title;
		}
		await sendAlertToAll({
			title: 'New request',
			body: `${title} — ${by}`,
			threadId: 'hub.requests',
			priority: '10',
			interruptionLevel: 'active'
		}).catch((e) => console.error('[req-poller] push failed', e instanceof Error ? e.message : e));
	}
	setLastSeen(Math.max(maxId, seen));
}

export function startRequestPoller(): void {
	if (G.__ndReqPoller) return;
	G.__ndReqPoller = true;
	// set the baseline immediately so a request in the first 2 min isn't missed
	void tick().catch(() => {});
	void tickGated().catch(() => {});
	setInterval(() => {
		tick().catch((e) => console.error('[req-poller]', e instanceof Error ? e.message : e));
		tickGated().catch((e) =>
			console.error('[req-poller:gated]', e instanceof Error ? e.message : e)
		);
	}, POLL_MS).unref();
	console.log('[req-poller] started (jellyseerr + gated)');
}
