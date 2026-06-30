// GET /v1/img/plex/{plexImagePath}?w={width}
//
// Image proxy (blueprint C5): fetch Plex posters/art with the X-Plex-Token injected
// SERVER-SIDE so the app never holds the token. Optional ?w= resizes via Plex's transcoder.
//
//   /v1/img/plex/library/metadata/122254/thumb/1782779112?w=300
//
// SECURITY (verify-home workflow finding): this MUST NOT be a general token-authenticated
// passthrough to the whole Plex API. Without an allowlist, /v1/img/plex/accounts leaks real
// usernames and /library/sections leaks disk paths — all with the admin token. So we:
//   1. allowlist {path} to image paths only (library/metadata/{id}/{thumb|art|...});
//   2. verify the resolved URL never escapes the Plex host (defends new URL() host-override);
//   3. only stream responses whose upstream content-type is an image;
//   4. never echo the token or a raw error back to the client.

import type { RequestHandler } from './$types';
import { PLEX_URL, PLEX_TOKEN } from '$env/static/private';

const base = PLEX_URL.replace(/\/?$/, '/');
const BASE_HOST = new URL(base).host;

// Plex image endpoints only: /library/metadata/{id}/{thumb|art|poster|banner|composite}[/{ts}]
const IMG_PATH = /^library\/metadata\/\d+\/(thumb|art|poster|banner|composite)(\/\d+)?$/;

export const GET: RequestHandler = async ({ params, url }) => {
	const path = (params.path ?? '').replace(/^\/+/, '');
	if (!IMG_PATH.test(path)) return new Response('not an image path', { status: 400 });

	const w = url.searchParams.get('w');
	let target: URL;
	if (w && /^\d{2,4}$/.test(w)) {
		target = new URL('photo/:/transcode', base);
		target.searchParams.set('url', `/${path}?X-Plex-Token=${PLEX_TOKEN}`);
		target.searchParams.set('width', w);
		target.searchParams.set('height', String(Math.round(Number(w) * 1.5)));
		target.searchParams.set('minSize', '1');
		target.searchParams.set('upscale', '1');
		target.searchParams.set('X-Plex-Token', PLEX_TOKEN);
	} else {
		target = new URL(path, base);
		target.searchParams.set('X-Plex-Token', PLEX_TOKEN);
	}

	// host-escape guard: the token only ever goes to the Plex host
	if (target.host !== BASE_HOST) return new Response('bad path', { status: 400 });

	try {
		const r = await fetch(target, { signal: AbortSignal.timeout(10000) });
		const ct = r.headers.get('content-type') ?? '';
		// only ever stream actual images — never proxy Plex API data even if a path slips through
		if (!r.ok || !ct.startsWith('image/'))
			return new Response('image unavailable', { status: 502 });
		return new Response(r.body, {
			status: 200,
			headers: { 'Content-Type': ct, 'Cache-Control': 'public, max-age=86400' }
		});
	} catch {
		return new Response('image unavailable', { status: 502 });
	}
};
