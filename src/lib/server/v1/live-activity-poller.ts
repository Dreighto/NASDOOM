// NASDOOM BFF — Live Activity poller.
//
// Keeps the Dynamic Island / lock-screen download activity truthful when the app is CLOSED: polls
// the real queue and pushes `update` ticks (priority 5) to the activity's push token, ends it with
// a brief "Done" frame when the download finishes, and (iOS 17.2+) push-STARTS the Island if a
// download begins while the app is fully closed. Self-gates until APNs + a token are present.

import { getQueue } from './queue';
import {
	apnsConfigured,
	activityUpdateToken,
	activityStartToken,
	sendLiveActivity,
	registerActivityToken
} from './apns';
import type { QueueItem } from './types';

const G = globalThis as unknown as { __ndLAPoller?: boolean };
const POLL_MS = 12_000; // ~as fast as iOS renders closed-app Live Activity pushes; widget ticks between
const APPLE_REF_EPOCH = 978_307_200; // unix secs at 2001-01-01 — Swift Date's default JSON encoding

let lastTitle = '';
let startedForId: string | null = null; // dedup push-to-start so we don't re-fire per tick

/** Map the BFF granular stage → the SAME label + phase the app's Stage enum shows. */
function stageMeta(stage: string): { label: string; phase: number } {
	switch (stage) {
		case 'downloading':
			return { label: 'Downloading', phase: 0 };
		case 'verifying':
			return { label: 'Verifying', phase: 1 };
		case 'repairing':
			return { label: 'Repairing', phase: 1 };
		case 'extracting':
			return { label: 'Extracting', phase: 1 };
		case 'moving':
			return { label: 'Moving', phase: 1 };
		case 'importpending':
			return { label: 'Import queued', phase: 2 };
		case 'importing':
			return { label: 'Importing', phase: 2 };
		case 'done':
			return { label: 'Done', phase: 3 };
		case 'paused':
			return { label: 'Paused', phase: 0 };
		case 'failed':
			return { label: 'Failed', phase: 0 };
		default:
			return { label: 'Downloading', phase: 0 };
	}
}

// Same FNV-1a-64 the app uses to name the cached poster (la-poster-<hash>.jpg). Sending the filename
// on closed-app pushes lets the widget re-show the poster the app already cached (server can't cache
// the image itself). Matches LiveActivityManager.cachePoster exactly.
const U64 = (1n << 64n) - 1n;
function posterFileName(url: string | undefined): string | undefined {
	if (!url) return undefined;
	let h = 1469598103934665603n;
	for (const b of Buffer.from(url, 'utf8')) {
		h = (h ^ BigInt(b)) & U64;
		h = (h * 1099511628211n) & U64;
	}
	return `la-poster-${h.toString()}.jpg`;
}

function etaText(sec?: number | null): string | undefined {
	if (!sec || sec <= 0) return undefined;
	const h = Math.floor(sec / 3600);
	const m = Math.floor((sec % 3600) / 60);
	const s = sec % 60;
	if (h) return `${h}h ${m}m`;
	if (m) return `${m}m ${s}s`;
	return `${s}s`;
}

const isActive = (i: QueueItem) =>
	i.stage !== 'done' && i.stage !== 'failed' && i.stage !== 'paused';

/** Content-state — keys MUST match the Swift DownloadActivityAttributes.ContentState exactly. */
function contentStateFor(primary: QueueItem, activeCount: number, done = false) {
	const meta = stageMeta(done ? 'done' : (primary.stage ?? 'downloading'));
	const more = activeCount - 1;
	const eta = done ? undefined : primary.etaSeconds;
	// absolute finish time as Swift Date's default JSON form (seconds since 2001) so the widget can
	// tick the ETA down locally between the ~12s server pushes.
	const etaEnd = eta && eta > 0 ? Math.floor(Date.now() / 1000) + eta - APPLE_REF_EPOCH : undefined;
	return {
		title: primary.title,
		stage: meta.label,
		progress: done ? 1 : primary.progress,
		etaText: done ? undefined : etaText(eta),
		etaEnd,
		detailText: more > 0 ? `+${more} more` : undefined,
		phaseIndex: meta.phase,
		isDone: done,
		posterFile: posterFileName(primary.poster) // widget re-shows the app-cached poster when closed
	};
}

async function tick(): Promise<void> {
	if (!apnsConfigured()) return;
	const updateTok = activityUpdateToken();
	const startTok = activityStartToken();
	if (!updateTok && !startTok) return; // no app has registered a token yet

	const q = await getQueue();
	const active = q.items.filter(isActive);
	const primary = active.sort(
		(a, b) =>
			stageMeta(b.stage ?? '').phase - stageMeta(a.stage ?? '').phase || b.progress - a.progress
	)[0];

	if (primary) {
		lastTitle = primary.title;
		if (updateTok) {
			const r = await sendLiveActivity(
				updateTok,
				'update',
				contentStateFor(primary, active.length),
				{
					staleSeconds: 90
				}
			);
			// only surface failures — a dead token means the activity ended without us noticing
			if (r.status !== 200 && r.status !== 0)
				console.log(`[la-poller] update → APNs ${r.status}${r.reason ? ' ' + r.reason : ''}`);
		} else if (startTok && startedForId !== primary.id) {
			// no running activity but the app is closed → push-START the Island.
			startedForId = primary.id;
			await sendLiveActivity(startTok, 'start', contentStateFor(primary, active.length), {
				attributes: { downloadId: primary.id, name: 'NASDOOM download' },
				alert: { title: 'Downloading', body: `${primary.title} — tracking in the Dynamic Island` }
			});
		}
	} else {
		// nothing active → end the activity with a brief Done frame, then reset.
		startedForId = null;
		if (updateTok) {
			await sendLiveActivity(
				updateTok,
				'end',
				{ title: lastTitle || 'Download', stage: 'Done', progress: 1, phaseIndex: 3, isDone: true },
				{ dismissSeconds: 30 }
			);
			registerActivityToken('update', null);
		}
	}
}

export function startLiveActivityPoller(): void {
	if (G.__ndLAPoller) return;
	G.__ndLAPoller = true;
	setInterval(() => {
		tick().catch((e) => console.error('[la-poller]', e instanceof Error ? e.message : e));
	}, POLL_MS).unref();
	console.log('[la-poller] started');
}
