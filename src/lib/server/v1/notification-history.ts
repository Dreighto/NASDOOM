// NASDOOM BFF — local notification history.
//
// The in-app notification center reads from here, not Gotify. Gotify is currently unconfigured
// (GOTIFY_URL/GOTIFY_TOKEN are empty in .env) — but even fully configured, nothing in this BFF
// ever posts INTO Gotify; every real alert (grabs, imports, health, new requests) goes straight
// to APNs via sendAlertToAll(), bypassing Gotify entirely. The old getNotifications() read
// exclusively from Gotify's /message history, so the in-app inbox was structurally guaranteed to
// stay empty forever regardless of how many pushes actually fired — confirmed live 2026-07-08
// (push notifications arriving on-device, GET /v1/notifications returning `{items: []}`).
//
// This journal is recorded by sendAlertToAll() itself, so the inbox can never drift from what
// was actually pushed. Capped to the most recent 200 entries — this is a notification center,
// not an audit log.

import fs from 'node:fs';
import path from 'node:path';

const STORE_PATH =
	process.env.NOTIFICATION_HISTORY_PATH ?? path.resolve('data', 'notification-history.json');
const MAX_ENTRIES = 200;

export interface NotificationHistoryEntry {
	id: number;
	app: string;
	title: string;
	message: string;
	priority: number;
	date: string; // ISO
}

/** threadId (from AlertPayload) → friendly app/source name for the inbox. */
function appNameForThread(threadId: string | undefined): string {
	switch (threadId) {
		case 'hub.requests':
			return 'Requests';
		case 'hub.downloads':
			return 'Downloads';
		case 'hub.health':
			return 'Health';
		default:
			return threadId?.startsWith('gotify-app-') ? 'Gotify' : 'NASDOOM';
	}
}

function load(): NotificationHistoryEntry[] {
	try {
		const arr = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
		return Array.isArray(arr) ? arr : [];
	} catch {
		return [];
	}
}

function save(entries: NotificationHistoryEntry[]): void {
	fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
	fs.writeFileSync(STORE_PATH, JSON.stringify(entries.slice(-MAX_ENTRIES)), 'utf8');
}

/** Record a sent alert so the in-app notification center can show it. Never throws. */
export function recordNotification(entry: {
	threadId?: string;
	title: string;
	message: string;
	priority?: number; // '10' APNs priority maps to a higher inbox priority than '5'
}): void {
	try {
		const entries = load();
		const id = (entries.at(-1)?.id ?? 0) + 1;
		entries.push({
			id,
			app: appNameForThread(entry.threadId),
			title: entry.title,
			message: entry.message,
			priority: entry.priority ?? 5,
			date: new Date().toISOString()
		});
		save(entries);
	} catch (e) {
		console.error('[notification-history] record failed', e instanceof Error ? e.message : e);
	}
}

export function readNotificationHistory(limit = 50): NotificationHistoryEntry[] {
	return load().slice(-limit).reverse(); // newest first
}

export function deleteNotificationHistoryEntry(id: number): void {
	save(load().filter((e) => e.id !== id));
}
