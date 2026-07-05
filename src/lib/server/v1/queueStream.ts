// NASDOOM BFF — shared QUEUE poller for SSE.
//
// ONE server-side poller fans out to all connected SSE clients (api-contract §5): we never
// poll SAB/arrs once-per-client. Starts on the first subscriber, stops on the last. Emits
// current-state frames (no seq-log replay in v1, C6); a reconnecting client just gets the
// next frame. adapter-node runs a single process, so this module singleton is shared safely.

import { getQueue, type QueueResponse } from './queue';

type Subscriber = (frame: QueueResponse) => void;

const subs = new Set<Subscriber>();
let timer: ReturnType<typeof setInterval> | null = null;
let last: QueueResponse | null = null;
let inFlight = false; // guard so a slow getQueue() doesn't let ticks stack up

// Adaptive cadence: poll fast while anything is in the queue, back off when idle. An empty queue
// changes rarely, so re-hitting the arrs every 1.5s just to confirm "still nothing" is waste. On a
// transient error we retry fast so an active download never stalls behind the idle interval.
const FAST_MS = 1500;
const IDLE_MS = 6000;
let stopped = true;

function scheduleNext(delay: number): void {
	if (stopped) return;
	timer = setTimeout(() => void tick(), delay);
}

async function tick(): Promise<void> {
	if (inFlight) {
		scheduleNext(FAST_MS); // a slow poll is still running — re-check soon, don't pile on
		return;
	}
	inFlight = true;
	let frame: QueueResponse | null = null;
	try {
		frame = await getQueue();
	} catch {
		// skip a bad poll; keep the stream alive
	} finally {
		inFlight = false;
	}
	if (frame) {
		last = frame;
		for (const s of [...subs]) {
			try {
				s(frame);
			} catch {
				subs.delete(s); // a dead client — drop it
			}
		}
	}
	// fast while any item is in the queue (or on error → retry soon); back off when idle
	scheduleNext(!frame || frame.items.length > 0 ? FAST_MS : IDLE_MS);
}

/** Subscribe to live queue frames. Returns an unsubscribe fn. */
export function subscribeQueue(fn: Subscriber): () => void {
	subs.add(fn);
	if (last) fn(last); // instant paint from the most recent frame
	if (stopped) {
		stopped = false;
		void tick(); // immediate first poll; each tick schedules the next itself (adaptive)
	}
	return () => {
		subs.delete(fn);
		if (subs.size === 0) {
			stopped = true;
			if (timer) {
				clearTimeout(timer);
				timer = null;
			}
			last = null;
		}
	};
}
