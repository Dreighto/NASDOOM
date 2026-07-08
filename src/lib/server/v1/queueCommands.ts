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

/**
 * Force an import the arr has blocked (rejected custom-format upgrade, naming mismatch, etc).
 * This is the operator's explicit override — they picked this release deliberately (via the
 * app's own release search), so a rejection from the arr's automatic quality-decision engine
 * should not be the last word. Mirrors what the arr's own web UI does when you click "Import"
 * on a manual-import candidate despite its rejections: it bypasses ALL of them, not just the
 * one shown in the queue, so a genuinely wrong/corrupt file could still get force-imported —
 * that's the tradeoff of an explicit override, not a bug.
 *
 * Verified end-to-end against a live Radarr instance (movie import) before shipping. The Sonarr
 * (series/episode) shape mirrors Radarr's per the shared Servarr API design but has NOT been
 * exercised against a real stuck Sonarr item — if it 400s, the error is surfaced rather than
 * silently swallowed, so a real failure is at least visible/debuggable.
 */
async function forceImport(service: 'sonarr' | 'radarr', downloadId: string): Promise<CmdResult> {
	const candidates = await callUpstream(service, '/api/v3/manualimport', { query: { downloadId } });
	if (!candidates.ok || !Array.isArray(candidates.json) || candidates.json.length === 0) {
		return { ok: false, action: 'forceImport', target: downloadId, error: 'no_import_candidates' };
	}

	const files = (candidates.json as unknown[]).map((c) => {
		const base = {
			id: g(c, 'id'),
			path: g(c, 'path'),
			quality: g(c, 'quality'),
			languages: g(c, 'languages'),
			releaseGroup: g(c, 'releaseGroup'),
			indexerFlags: g(c, 'indexerFlags') ?? 0,
			downloadId
		};
		if (service === 'radarr') {
			return { ...base, movieId: g(g(c, 'movie'), 'id') };
		}
		const episodes = g(c, 'episodes');
		const episodeIds = Array.isArray(episodes)
			? episodes.map((e) => g(e, 'id')).filter((id) => typeof id === 'number')
			: [];
		return { ...base, seriesId: g(g(c, 'series'), 'id'), episodeIds };
	});

	const missingKey = files.some((f) =>
		service === 'radarr' ? !g(f, 'movieId') : !g(f, 'seriesId')
	);
	if (missingKey) {
		return {
			ok: false,
			action: 'forceImport',
			target: downloadId,
			error: 'candidate_missing_media_id'
		};
	}

	const r = await callUpstream(service, '/api/v3/command', {
		method: 'POST',
		body: { name: 'ManualImport', files, importMode: 'auto' }
	});
	return { ok: r.ok, action: 'forceImport', target: downloadId, error: r.ok ? undefined : r.error };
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
	// arr-import item id looks like "sonarr:123" — cancel or forceImport only (C3). The record id
	// is concatenated into a path and callUpstream's `new URL` normalizes `..`, so a crafted id
	// (sonarr:1%2F..%2Fblocklist) could escape to another arr endpoint — require digits only.
	if (id.includes(':')) {
		const [svc, rec] = id.split(':');
		const service = ARR[svc];
		if (!service || !/^\d+$/.test(rec)) return { ok: false, action, target: id, error: 'bad_id' };
		if (service !== 'sonarr' && service !== 'radarr')
			return { ok: false, action, target: id, error: 'unsupported_on_import_lane' };

		if (action === 'forceImport') {
			// need the record's downloadId to query manual-import candidates for it specifically
			const q = await callUpstream(service, '/api/v3/queue', { query: { pageSize: '200' } });
			const records = Array.isArray(q.json && (q.json as Record<string, unknown>).records)
				? ((q.json as Record<string, unknown>).records as unknown[])
				: [];
			const record = records.find((r) => String((r as Record<string, unknown>).id) === rec);
			const downloadId = record ? String((record as Record<string, unknown>).downloadId ?? '') : '';
			if (!downloadId) return { ok: false, action, target: id, error: 'record_not_found' };
			return forceImport(service, downloadId);
		}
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
