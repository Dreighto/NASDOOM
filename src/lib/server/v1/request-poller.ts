// NASDOOM BFF — new-request notifier. Polls Jellyseerr for genuinely NEW requests and pings the
// operator, so a friend requesting through the bot always surfaces — independent of Jellyseerr's
// (flaky) webhook. Persists a last-seen request id so it never re-pings or storms on restart.

import { callUpstream } from './upstream';
import { sendAlertToAll, apnsConfigured } from './apns';
import { get, numOrUndef as num, str } from './_util';
import fs from 'node:fs';
import path from 'node:path';

const STORE = process.env.REQUEST_POLLER_STATE ?? path.resolve('data', 'request-poller.json');
const POLL_MS = 120_000;
const G = globalThis as unknown as { __ndReqPoller?: boolean };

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
	void tick().catch(() => {}); // set the baseline immediately so a request in the first 2 min isn't missed
	setInterval(() => {
		tick().catch((e) => console.error('[req-poller]', e instanceof Error ? e.message : e));
	}, POLL_MS).unref();
	console.log('[req-poller] started');
}
