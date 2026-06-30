// GET /v1/img/plex/{plexImagePath}?w={width}
//
// Image proxy (blueprint C5): the app references posters/art by their Plex path; this route
// fetches them from Plex with the X-Plex-Token injected SERVER-SIDE and streams them back,
// so the app never holds the Plex token. Optional ?w= uses Plex's photo transcoder to resize.
//
// e.g. /v1/img/plex/library/metadata/122254/thumb/1782779112?w=300

import type { RequestHandler } from './$types';
import { PLEX_URL, PLEX_TOKEN } from '$env/static/private';

const base = PLEX_URL.replace(/\/?$/, '/');

export const GET: RequestHandler = async ({ params, url }) => {
	const path = (params.path ?? '').replace(/^\//, '');
	if (!path) return new Response('missing path', { status: 400 });

	const w = url.searchParams.get('w');
	let target: string;
	if (w && /^\d{2,4}$/.test(w)) {
		// Plex photo transcoder: /photo/:/transcode?url=<local path>&width=&height=
		const t = new URL('photo/:/transcode', base);
		t.searchParams.set('url', `/${path}?X-Plex-Token=${PLEX_TOKEN}`);
		t.searchParams.set('width', w);
		t.searchParams.set('height', String(Math.round(Number(w) * 1.5)));
		t.searchParams.set('minSize', '1');
		t.searchParams.set('upscale', '1');
		t.searchParams.set('X-Plex-Token', PLEX_TOKEN);
		target = t.toString();
	} else {
		const t = new URL(path, base);
		t.searchParams.set('X-Plex-Token', PLEX_TOKEN);
		target = t.toString();
	}

	try {
		const r = await fetch(target, { signal: AbortSignal.timeout(10000) });
		if (!r.ok) return new Response('image unavailable', { status: 502 });
		return new Response(r.body, {
			status: 200,
			headers: {
				'Content-Type': r.headers.get('content-type') ?? 'image/jpeg',
				'Cache-Control': 'public, max-age=86400'
			}
		});
	} catch (e) {
		return new Response(e instanceof Error ? e.message : 'fetch failed', { status: 502 });
	}
};
