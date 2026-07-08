// NASDOOM BFF — NOTIFICATIONS (in-app inbox).
//
// Backed by the local notification-history journal (notification-history.ts), NOT Gotify.
// Gotify is currently unconfigured (GOTIFY_URL/GOTIFY_TOKEN empty), and even configured, nothing
// in this BFF posts alerts INTO Gotify — every real alert goes straight to APNs via
// sendAlertToAll(), which is also where the journal gets written. See notification-history.ts
// for the full story (confirmed live 2026-07-08: pushes arriving on-device, this endpoint
// returning an empty list under the old Gotify-only implementation).
//
// Read-state is tracked CLIENT-side (last-seen id) — the journal has no per-client read flag,
// matching the same convention the old Gotify-backed version used.

import { readNotificationHistory, deleteNotificationHistoryEntry } from './notification-history';

export interface NotificationItem {
	id: number;
	appId: number;
	app: string; // resolved application/source name
	title: string;
	message: string;
	priority: number;
	date: string; // ISO
}

export interface NotificationsResponse {
	items: NotificationItem[];
}

export async function getNotifications(limit = 50): Promise<NotificationsResponse> {
	const items = readNotificationHistory(limit).map(
		(e): NotificationItem => ({
			id: e.id,
			appId: 0,
			app: e.app,
			title: e.title,
			message: e.message,
			priority: e.priority,
			date: e.date
		})
	);
	return { items };
}

/** Dismiss a single notification. */
export async function deleteNotification(id: number): Promise<{ ok: boolean }> {
	deleteNotificationHistoryEntry(id);
	return { ok: true };
}
