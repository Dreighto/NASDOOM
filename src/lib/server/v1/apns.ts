// NASDOOM BFF — APNs push sender.
//
// Reuses the team-wide APNs auth key (Q58T84B88N, team G3KJW4VXM9) — an APNs key authenticates push
// for every app on the team, so we just target NASDOOM's bundle. Zero new deps: the provider JWT
// (ES256) is signed with node crypto against the .p8, delivery is node http2. Token store is a small
// JSON file (device tokens for alerts + the current Live Activity push token for Island updates).
//
// SELF-GATING: every entry point is a no-op until APNS_KEY_PATH + APNS_KEY_ID + APNS_TEAM_ID are set
// and the .p8 exists.

import fs from 'node:fs';
import path from 'node:path';
import http2 from 'node:http2';
import crypto from 'node:crypto';
import { recordNotification } from './notification-history';

const KEY_ID = process.env.APNS_KEY_ID ?? '';
const TEAM_ID = process.env.APNS_TEAM_ID ?? '';
const BUNDLE_ID = process.env.APNS_BUNDLE_ID ?? 'com.dreighto.nasdoom';
const KEY_PATH = process.env.APNS_KEY_PATH ?? '';
const PRODUCTION = process.env.APNS_PRODUCTION === 'true';
const STORE_PATH = process.env.APNS_STORE_PATH ?? path.resolve('data', 'push-tokens.json');

export function apnsConfigured(): boolean {
	if (process.env.APNS_DISABLED === 'true') return false;
	return !!KEY_PATH && !!KEY_ID && !!TEAM_ID && fs.existsSync(KEY_PATH);
}

// ── token store (JSON file) ─────────────────────────────────────────────────
interface TokenStore {
	devices: Record<string, string>; // deviceId → APNs device token (for alerts)
	activityUpdate: string | null; // Live Activity push token (update a running activity)
	activityStart: string | null; // push-to-start token (start an activity when the app is closed)
}

function readStore(): TokenStore {
	try {
		const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
		return {
			devices: raw.devices ?? {},
			activityUpdate: raw.activityUpdate ?? null,
			activityStart: raw.activityStart ?? null
		};
	} catch {
		return { devices: {}, activityUpdate: null, activityStart: null };
	}
}

function writeStore(s: TokenStore): void {
	fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
	fs.writeFileSync(STORE_PATH, JSON.stringify(s, null, 2), 'utf8');
}

export function registerDeviceToken(deviceId: string, token: string): void {
	if (!deviceId || !token) return;
	const s = readStore();
	s.devices[deviceId] = token;
	writeStore(s);
}

export function registerActivityToken(kind: 'update' | 'start', token: string | null): void {
	const s = readStore();
	if (kind === 'update') s.activityUpdate = token;
	else s.activityStart = token;
	writeStore(s);
}

export function activityUpdateToken(): string | null {
	return readStore().activityUpdate;
}

function removeDeviceToken(token: string): void {
	const s = readStore();
	let changed = false;
	for (const [id, t] of Object.entries(s.devices))
		if (t === token) {
			delete s.devices[id];
			changed = true;
		}
	// A dead activity token (e.g. a stale/other-environment install) must clear its slot too, or the
	// Live Activity poller keeps pushing to it forever.
	if (s.activityUpdate === token) {
		s.activityUpdate = null;
		changed = true;
	}
	if (s.activityStart === token) {
		s.activityStart = null;
		changed = true;
	}
	if (changed) writeStore(s);
}

// ── provider JWT (ES256, cached ~50 min) ────────────────────────────────────
function base64url(buf: Buffer): string {
	return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let jwtCache: { token: string; mintedAt: number } | null = null;
function providerJwt(): string {
	if (jwtCache && Date.now() - jwtCache.mintedAt < 50 * 60_000) return jwtCache.token;
	const key = fs.readFileSync(KEY_PATH, 'utf8');
	const header = base64url(Buffer.from(JSON.stringify({ alg: 'ES256', kid: KEY_ID })));
	const claims = base64url(
		Buffer.from(JSON.stringify({ iss: TEAM_ID, iat: Math.floor(Date.now() / 1000) }))
	);
	const input = `${header}.${claims}`;
	const sig = crypto.createSign('SHA256').update(input).sign({ key, dsaEncoding: 'ieee-p1363' });
	const token = `${input}.${base64url(sig)}`;
	jwtCache = { token, mintedAt: Date.now() };
	return token;
}

function host(): string {
	return PRODUCTION ? 'https://api.push.apple.com' : 'https://api.sandbox.push.apple.com';
}

interface SendResult {
	status: number;
	reason?: string;
}

/** Low-level POST /3/device/{token} with the given headers + JSON body. */
function post(token: string, headers: Record<string, string>, body: string): Promise<SendResult> {
	return new Promise((resolve) => {
		const client = http2.connect(host());
		client.on('error', () => resolve({ status: 0, reason: 'connect_error' }));
		const req = client.request({
			':method': 'POST',
			':path': `/3/device/${token}`,
			authorization: `bearer ${providerJwt()}`,
			'content-type': 'application/json',
			...headers
		});
		let status = 0;
		let data = '';
		req.on('response', (h) => (status = Number(h[':status']) || 0));
		req.setEncoding('utf8');
		req.on('data', (c) => (data += c));
		req.on('end', () => {
			client.close();
			let reason: string | undefined;
			if (status !== 200) {
				try {
					reason = JSON.parse(data)?.reason;
				} catch {
					/* non-JSON */
				}
				if (status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered')
					removeDeviceToken(token);
			}
			resolve({ status, reason });
		});
		req.on('error', () => {
			client.close();
			resolve({ status: 0, reason: 'request_error' });
		});
		req.end(body);
	});
}

// ── alert push ──────────────────────────────────────────────────────────────
export interface AlertPayload {
	title: string;
	body: string;
	badge?: number;
	threadId?: string;
	priority?: '5' | '10'; // APNs delivery priority (default 10)
	interruptionLevel?: 'passive' | 'active' | 'time-sensitive' | 'critical';
	silent?: boolean; // no sound (for low-priority alerts)
	url?: string; // deep-link (Gotify click url)
}

export async function sendAlert(token: string, p: AlertPayload): Promise<SendResult> {
	const aps: Record<string, unknown> = { alert: { title: p.title, body: p.body } };
	if (!p.silent) aps.sound = 'default';
	if (p.badge !== undefined) aps.badge = p.badge;
	if (p.threadId) aps['thread-id'] = p.threadId;
	if (p.interruptionLevel) aps['interruption-level'] = p.interruptionLevel;
	const body: Record<string, unknown> = { aps };
	if (p.url) body.url = p.url;
	return post(
		token,
		{ 'apns-topic': BUNDLE_ID, 'apns-push-type': 'alert', 'apns-priority': p.priority ?? '10' },
		JSON.stringify(body)
	);
}

export async function sendAlertToAll(p: AlertPayload): Promise<{ sent: number; failed: number }> {
	if (!apnsConfigured()) return { sent: 0, failed: 0 };
	// Record regardless of delivery outcome below — the in-app inbox represents "this happened",
	// not "this device successfully received a push" (a stale/bad token shouldn't hide the event).
	recordNotification({
		threadId: p.threadId,
		title: p.title,
		message: p.body,
		priority: p.priority === '10' ? 8 : 5
	});
	const tokens = Object.values(readStore().devices);
	let sent = 0;
	let failed = 0;
	for (const t of tokens) {
		const r = await sendAlert(t, p).catch(() => ({ status: 0 }) as SendResult);
		if (r.status === 200) sent++;
		else failed++;
	}
	return { sent, failed };
}

// ── Live Activity push (start / update / end when the app is closed) ──
export async function sendLiveActivity(
	token: string,
	event: 'update' | 'end' | 'start',
	contentState: Record<string, unknown>,
	opts: {
		staleSeconds?: number;
		dismissSeconds?: number;
		attributes?: Record<string, unknown>; // 'start' only
		alert?: { title: string; body: string }; // 'start' only (Apple requires it)
	} = {}
): Promise<SendResult> {
	const now = Math.floor(Date.now() / 1000);
	const aps: Record<string, unknown> = { timestamp: now, event, 'content-state': contentState };
	if (opts.staleSeconds) aps['stale-date'] = now + opts.staleSeconds;
	if (event === 'end' && opts.dismissSeconds !== undefined)
		aps['dismissal-date'] = now + opts.dismissSeconds;
	if (event === 'start') {
		aps['attributes-type'] = 'DownloadActivityAttributes';
		aps['attributes'] = opts.attributes ?? {};
		aps['input-push-token'] = 1; // iOS mints an update token for the new activity
		if (opts.alert) aps['alert'] = { title: opts.alert.title, body: opts.alert.body };
	}
	// Priority 10 for everything: priority-5 Live Activity updates are delivered "when battery-
	// efficient" and get deferred for minutes, which reads as a frozen Island. With the frequent-
	// updates entitlement the budget comfortably covers a ~20s progress cadence.
	const priority = '10';
	return post(
		token,
		{
			'apns-topic': `${BUNDLE_ID}.push-type.liveactivity`,
			'apns-push-type': 'liveactivity',
			'apns-priority': priority
		},
		JSON.stringify({ aps })
	);
}

/** The Live Activity push-to-start token (start the Island when the app is fully closed). */
export function activityStartToken(): string | null {
	return readStore().activityStart;
}
