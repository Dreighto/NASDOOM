// NASDOOM BFF — NOTIFICATIONS (Gotify).
//
// Gotify is where the whole stack drops alerts (grabs, imports, errors, the NAS bot). This reads
// the message history via a client token and normalizes it for the app's notification center.
// Live updates come from Gotify's WebSocket (bridged separately); this is the history + backfill.
//
// Read-state is tracked CLIENT-side (last-seen id), since Gotify has no per-client read flag.

import { callUpstream } from './upstream';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export interface NotificationItem {
	id: number;
	appId: number;
	app: string; // resolved application name
	title: string;
	message: string;
	priority: number; // Gotify 0-10 (higher = more urgent)
	date: string; // ISO
}

export interface NotificationsResponse {
	items: NotificationItem[];
}

/** Map Gotify appId → name so the app can badge/group by source (Sonarr, Radarr, NAS bot, …). */
async function appNames(): Promise<Map<number, string>> {
	const r = await callUpstream('gotify', '/application', { timeoutMs: 5000 });
	const map = new Map<number, string>();
	if (r.ok) {
		for (const a of arr(r.json)) {
			const id = num(get(a, 'id'));
			const name = str(get(a, 'name'));
			if (id != null && name) map.set(id, name);
		}
	}
	return map;
}

export async function getNotifications(limit = 50): Promise<NotificationsResponse> {
	const [msgs, names] = await Promise.all([
		callUpstream('gotify', '/message', { query: { limit: String(limit) }, timeoutMs: 6000 }),
		appNames()
	]);
	if (!msgs.ok) return { items: [] };
	const items = arr(get(msgs.json, 'messages'))
		.map((m): NotificationItem | null => {
			const id = num(get(m, 'id'));
			if (id == null) return null;
			const appId = num(get(m, 'appid')) ?? 0;
			return {
				id,
				appId,
				app: names.get(appId) ?? 'Notification',
				title: str(get(m, 'title')) ?? '',
				message: str(get(m, 'message')) ?? '',
				priority: num(get(m, 'priority')) ?? 0,
				date: str(get(m, 'date')) ?? ''
			};
		})
		.filter((m): m is NotificationItem => m !== null);
	return { items };
}

/** Dismiss a single message. */
export async function deleteNotification(id: number): Promise<{ ok: boolean }> {
	const r = await callUpstream('gotify', `/message/${id}`, { method: 'DELETE', timeoutMs: 5000 });
	return { ok: r.ok };
}
