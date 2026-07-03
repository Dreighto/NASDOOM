// NASDOOM BFF — Gotify → APNs bridge.
//
// Watches the Gotify WebSocket /stream (newly-created messages only, no history replay) and forwards
// each to APNs so the stack's alerts (grabs, imports, errors, the NAS bot) reach the phone even when
// the app is closed. Self-gates: no-op until GOTIFY_URL + GOTIFY_TOKEN are set. Uses Node 22's global
// WebSocket (no `ws` dep); the token rides in the query string since the WHATWG WebSocket API can't
// set headers (fine over the private tailnet). Priority-mapped, filtered, and dedup'd.

import { apnsConfigured, sendAlertToAll } from './apns';

const G = globalThis as unknown as { __ndGotifyBridge?: boolean };

const MIN_FORWARD_PRIORITY = Number(process.env.GOTIFY_MIN_PRIORITY ?? 4); // skip low chatter
let lastPushedId = 0;
let backoff = 1000;
const MAX_BACKOFF = 60_000;
let refreshTimer: ReturnType<typeof setInterval> | null = null;
let currentWs: WebSocket | null = null;

interface GotifyMessage {
	id: number;
	appid: number;
	title?: string;
	message: string;
	priority?: number;
	date?: string;
	extras?: Record<string, unknown>;
}

function wsUrl(): string | null {
	const base = process.env.GOTIFY_URL;
	const token = process.env.GOTIFY_TOKEN;
	if (!base || !token) return null;
	return `${base.replace(/^http/, 'ws').replace(/\/$/, '')}/stream?token=${encodeURIComponent(token)}`;
}

/** Gotify priority (0-10) → APNs delivery + interruption level. */
function mapPriority(p: number): {
	priority: '5' | '10';
	interruptionLevel: 'passive' | 'active' | 'time-sensitive';
	silent: boolean;
} {
	if (p <= 3) return { priority: '5', interruptionLevel: 'passive', silent: true };
	if (p <= 7) return { priority: '10', interruptionLevel: 'active', silent: false };
	// 8-10 → time-sensitive (critical needs a special Apple entitlement we don't have)
	return { priority: '10', interruptionLevel: 'time-sensitive', silent: false };
}

function clickUrl(m: GotifyMessage): string | undefined {
	const n = m.extras?.['client::notification'] as { click?: { url?: string } } | undefined;
	return n?.click?.url;
}

async function handleMessage(raw: string): Promise<void> {
	let m: GotifyMessage;
	try {
		m = JSON.parse(raw);
	} catch {
		return;
	}
	if (typeof m.id !== 'number' || m.id <= lastPushedId) return; // dedup / out-of-order guard
	lastPushedId = m.id;
	const prio = m.priority ?? 5;
	if (prio < MIN_FORWARD_PRIORITY) return; // filter low-priority noise
	const map = mapPriority(prio);
	await sendAlertToAll({
		title: m.title || 'NASDOOM',
		body: m.message,
		threadId: `gotify-app-${m.appid}`,
		priority: map.priority,
		interruptionLevel: map.interruptionLevel,
		silent: map.silent,
		url: clickUrl(m)
	}).catch((e) => console.error('[gotify-bridge] push failed', e instanceof Error ? e.message : e));
}

function connect(): void {
	const url = wsUrl();
	if (!url) return; // not configured yet
	// close any prior socket first so the periodic refresh doesn't stack connections.
	if (currentWs) {
		try {
			currentWs.close();
		} catch {
			/* noop */
		}
		currentWs = null;
	}
	let ws: WebSocket;
	try {
		ws = new WebSocket(url);
	} catch {
		scheduleReconnect();
		return;
	}
	currentWs = ws;
	ws.addEventListener('open', () => {
		backoff = 1000;
		console.log('[gotify-bridge] connected');
	});
	ws.addEventListener('message', (ev: MessageEvent) => {
		void handleMessage(typeof ev.data === 'string' ? ev.data : String(ev.data));
	});
	ws.addEventListener('close', () => scheduleReconnect());
	ws.addEventListener('error', () => {
		try {
			ws.close();
		} catch {
			/* noop */
		}
	});
}

function scheduleReconnect(): void {
	const wait = Math.min(backoff, MAX_BACKOFF) + Math.random() * 500;
	setTimeout(connect, wait).unref?.();
	backoff = Math.min(backoff * 2, MAX_BACKOFF);
}

export function startGotifyBridge(): void {
	if (G.__ndGotifyBridge) return;
	if (!wsUrl() || !apnsConfigured()) return; // dormant until Gotify + APNs are configured
	G.__ndGotifyBridge = true;
	connect();
	// half-open-connection guard: force a fresh connection every ~25 min (undici WS auto-pongs
	// Gotify's keepalive pings, but a silently-dead TCP won't always emit 'close').
	refreshTimer = setInterval(() => {
		// a reconnect is cheap; /stream never replays history so no storm.
		connect();
	}, 25 * 60_000);
	refreshTimer.unref?.();
	console.log('[gotify-bridge] started');
}
