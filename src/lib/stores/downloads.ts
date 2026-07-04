import { writable, type Writable } from 'svelte/store';
import { getQueue } from '$lib/api/sabnzbd';

export type CombinedQueueItem = {
	id: string;
	name: string;
	source: 'sabnzbd';
	status: string;
	size: number;
	sizeleft: number;
	speed: number;
	eta?: string;
	progress: number;
};

export const downloads: Writable<CombinedQueueItem[]> = writable([]);

let intervalId: ReturnType<typeof setInterval> | null = null;

async function poll(): Promise<void> {
	try {
		const queue = await getQueue();
		const speedBytesPerSec = parseFloat(queue.kbpersec) * 1024;

		const items: CombinedQueueItem[] = queue.slots.map((slot) => ({
			id: slot.nzo_id,
			name: slot.filename,
			source: 'sabnzbd',
			status: slot.status,
			size: parseFloat(slot.mb) * 1024 * 1024,
			sizeleft: parseFloat(slot.mbleft) * 1024 * 1024,
			speed: slot.status === 'Downloading' ? speedBytesPerSec : 0,
			eta: slot.timeleft || undefined,
			progress: parseFloat(slot.percentage) / 100
		}));

		downloads.set(items);
	} catch {
		downloads.set([]);
	}
}

function startInterval(): void {
	if (intervalId !== null) return;
	void poll();
	intervalId = setInterval(() => void poll(), 3_000);
}

function stopInterval(): void {
	if (intervalId === null) return;
	clearInterval(intervalId);
	intervalId = null;
}

function onVisibility(): void {
	if (document.hidden) {
		stopInterval();
	} else {
		void poll();
		startInterval();
	}
}

let listening = false;

export function startPolling(): void {
	startInterval();
	if (!listening) {
		document.addEventListener('visibilitychange', onVisibility);
		listening = true;
	}
}

export function stopPolling(): void {
	stopInterval();
	if (listening) {
		document.removeEventListener('visibilitychange', onVisibility);
		listening = false;
	}
}
