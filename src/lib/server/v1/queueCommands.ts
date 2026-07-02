// NASDOOM BFF — QUEUE transport commands (composed writes, C4).
//
// Stage-aware routing per the transport matrix (C3):
//   SAB items    : pause / resume / cancel / priority   (+ global speed cap)
//   arr-import   : cancel (remove) only — no pause/priority/speed on the import lane
// Global        : pause-all / resume-all / speed cap
//
// All writes go through the BFF (never the dumb passthrough). SAB calls are GET (SAB rejects
// cross-origin POST); we hit SAB directly server-side so there is no cross-site referer issue.

import { callUpstream } from './upstream';
import type { ServiceId } from './types';

export interface CmdResult {
	ok: boolean;
	action: string;
	target?: string;
	error?: string;
}

async function sabCall(query: Record<string, string>): Promise<boolean> {
	const r = await callUpstream('sabnzbd', '/api', { query: { ...query, output: 'json' } });
	if (!r.ok) return false;
	const status = (r.json as Record<string, unknown> | undefined)?.status;
	return status !== false; // SAB returns {status:true} on success, {status:false} on reject
}

export async function globalCommand(
	action: string,
	value?: number,
	unit?: 'percent' | 'mbps'
): Promise<CmdResult> {
	let ok: boolean;
	switch (action) {
		case 'pause':
			ok = await sabCall({ mode: 'pause' });
			break;
		case 'resume':
			ok = await sabCall({ mode: 'resume' });
			break;
		case 'speedcap': {
			// 0 = unlimited (either unit). 'mbps' → absolute "NM"; default percent "N%".
			// Absolute always throttles; percent needs a configured line speed in SAB.
			const v = value ?? 0;
			ok = await sabCall({
				mode: 'config',
				name: 'speedlimit',
				value: unit === 'mbps' ? `${v}M` : `${v}%`
			});
			break;
		}
		default:
			return { ok: false, action, error: 'unknown_global_action' };
	}
	return { ok, action, target: 'global', error: ok ? undefined : 'upstream_rejected' };
}

const ARR: Record<string, ServiceId> = { sonarr: 'sonarr', radarr: 'radarr' };

export async function itemCommand(id: string, action: string, value?: number): Promise<CmdResult> {
	// arr-import item id looks like "sonarr:123" — cancel only (C3). The record id is
	// concatenated into a path and callUpstream's `new URL` normalizes `..`, so a crafted id
	// (sonarr:1%2F..%2Fblocklist) could escape to another arr endpoint — require digits only.
	if (id.includes(':')) {
		const [svc, rec] = id.split(':');
		const service = ARR[svc];
		if (!service || !/^\d+$/.test(rec)) return { ok: false, action, target: id, error: 'bad_id' };
		if (action !== 'cancel')
			return { ok: false, action, target: id, error: 'unsupported_on_import_lane' };
		const r = await callUpstream(service, `/api/v3/queue/${rec}`, {
			method: 'DELETE',
			query: { removeFromClient: 'true', blocklist: 'false' }
		});
		return { ok: r.ok, action, target: id, error: r.ok ? undefined : r.error };
	}

	// SAB item (nzo_id)
	let ok: boolean;
	switch (action) {
		case 'pause':
			ok = await sabCall({ mode: 'queue', name: 'pause', value: id });
			break;
		case 'resume':
			ok = await sabCall({ mode: 'queue', name: 'resume', value: id });
			break;
		case 'cancel':
			ok = await sabCall({ mode: 'queue', name: 'delete', value: id, del_files: '1' });
			break;
		case 'priority':
			// SAB priority: -1 low, 0 normal, 1 high, 2 force
			ok = await sabCall({
				mode: 'queue',
				name: 'priority',
				value: id,
				value2: String(value ?? 0)
			});
			break;
		default:
			return { ok: false, action, target: id, error: 'unknown_action' };
	}
	return { ok, action, target: id, error: ok ? undefined : 'upstream_rejected' };
}

const g = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;

/** Cancel EVERY active download in one shot — SAB queue (delete=all) + both arr import lanes. */
export async function clearAll(): Promise<{ ok: boolean; cleared: number }> {
	let cleared = 0;

	// count SAB items (for a meaningful total), then delete the whole SAB queue + partial files
	const sabQ = await callUpstream('sabnzbd', '/api', { query: { mode: 'queue', output: 'json' } });
	const sabSlots = g(g(sabQ.json, 'queue'), 'slots');
	if (Array.isArray(sabSlots)) cleared += sabSlots.length;
	const sabOk = await sabCall({ mode: 'queue', name: 'delete', value: 'all', del_files: '1' });

	// arr import lanes — remove queued items concurrently (audit: strictly-sequential awaits made
	// a large clear take minutes; bounded chunks keep it fast without hammering the arrs)
	await Promise.all(
		(['sonarr', 'radarr'] as const).map(async (service) => {
			const q = await callUpstream(service, '/api/v3/queue', { query: { pageSize: '200' } });
			const records = g(q.json, 'records');
			if (!Array.isArray(records)) return;
			const ids = records.map((rec) => Number(g(rec, 'id'))).filter((id) => Number.isInteger(id));
			const CHUNK = 8;
			for (let i = 0; i < ids.length; i += CHUNK) {
				const done = await Promise.allSettled(
					ids.slice(i, i + CHUNK).map((id) =>
						callUpstream(service, `/api/v3/queue/${id}`, {
							method: 'DELETE',
							query: { removeFromClient: 'true', blocklist: 'false' }
						})
					)
				);
				cleared += done.filter((d) => d.status === 'fulfilled' && d.value.ok).length;
			}
		})
	);

	return { ok: sabOk, cleared };
}
