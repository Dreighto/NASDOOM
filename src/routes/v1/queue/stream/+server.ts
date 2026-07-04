// GET /v1/queue/stream — Server-Sent Events: live queue frames.
//
// One shared poller (queueStream) feeds every connected client. Each frame is the full
// current-state QueueResponse (same shape as GET /v1/queue), tagged as a named `queue`
// event. Keepalive comments hold the connection open through proxies.

import type { RequestHandler } from './$types';
import { subscribeQueue } from '$lib/server/v1/queueStream';

export const GET: RequestHandler = ({ request }) => {
	const enc = new TextEncoder();

	const stream = new ReadableStream({
		start(controller) {
			let closed = false;
			let unsub: () => void = () => {};
			// eslint-disable-next-line prefer-const -- assigned in start(), captured by the cancel() closure
			let keepalive: ReturnType<typeof setInterval>;

			const close = () => {
				if (closed) return;
				closed = true;
				clearInterval(keepalive);
				unsub();
				try {
					controller.close();
				} catch {
					/* already closed */
				}
			};

			const write = (chunk: string): boolean => {
				if (closed) return false;
				try {
					controller.enqueue(enc.encode(chunk));
					return true;
				} catch {
					close();
					return false;
				}
			};
			const send = (event: string, data: unknown) =>
				write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

			send('hello', { ok: true, ts: Date.now() });
			unsub = subscribeQueue((frame) => send('queue', frame));
			keepalive = setInterval(() => write(': keepalive\n\n'), 20000);
			request.signal.addEventListener('abort', close);
		}
	});

	return new Response(stream, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache, no-transform',
			Connection: 'keep-alive',
			'X-Accel-Buffering': 'no'
		}
	});
};
