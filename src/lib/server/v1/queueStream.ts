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

const INTERVAL_MS = 1500;

async function tick(): Promise<void> {
	if (inFlight) return; // previous poll still running — skip this tick, don't pile on
	inFlight = true;
	let frame: QueueResponse;
	try {
		frame = await getQueue();
	} catch {
		return; // skip a bad poll; keep the stream alive
	} finally {
		inFlight = false;
	}
	last = frame;
	for (const s of [...subs]) {
		try {
			s(frame);
		} catch {
			subs.delete(s); // a dead client — drop it
		}
	}
}

/** Subscribe to live queue frames. Returns an unsubscribe fn. */
export function subscribeQueue(fn: Subscriber): () => void {
	subs.add(fn);
	if (last) fn(last); // instant paint from the most recent frame
	if (!timer) {
		void tick(); // immediate first poll
		timer = setInterval(() => void tick(), INTERVAL_MS);
	}
	return () => {
		subs.delete(fn);
		if (subs.size === 0 && timer) {
			clearInterval(timer);
			timer = null;
			last = null;
		}
	};
}
