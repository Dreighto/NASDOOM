import type { RequestHandler } from '@sveltejs/kit';
import {
	SONARR_URL, SONARR_API_KEY,
	RADARR_URL, RADARR_API_KEY,
	SABNZBD_URL, SABNZBD_API_KEY,
	NZBGET_URL, NZBGET_USER, NZBGET_PASS,
	PLEX_URL, PLEX_TOKEN,
	TAUTULLI_URL, TAUTULLI_API_KEY,
	PROWLARR_URL, PROWLARR_API_KEY,
	JELLYSEERR_URL, JELLYSEERR_API_KEY
} from '$env/static/private';

type ServiceConfig =
	| { type: 'x-api-key'; baseUrl: string; key: string }
	| { type: 'query-apikey'; baseUrl: string; key: string }
	| { type: 'basic'; baseUrl: string; user: string; pass: string }
	| { type: 'plex-token'; baseUrl: string; token: string };

const SERVICES: Record<string, ServiceConfig> = {
	sonarr:     { type: 'x-api-key',    baseUrl: SONARR_URL,     key: SONARR_API_KEY },
	radarr:     { type: 'x-api-key',    baseUrl: RADARR_URL,     key: RADARR_API_KEY },
	sabnzbd:    { type: 'query-apikey', baseUrl: SABNZBD_URL,    key: SABNZBD_API_KEY },
	nzbget:     { type: 'basic',        baseUrl: NZBGET_URL,     user: NZBGET_USER, pass: NZBGET_PASS },
	plex:       { type: 'plex-token',   baseUrl: PLEX_URL,       token: PLEX_TOKEN },
	tautulli:   { type: 'query-apikey', baseUrl: TAUTULLI_URL,   key: TAUTULLI_API_KEY },
	prowlarr:   { type: 'x-api-key',    baseUrl: PROWLARR_URL,   key: PROWLARR_API_KEY },
	jellyseerr: { type: 'x-api-key',    baseUrl: JELLYSEERR_URL, key: JELLYSEERR_API_KEY }
};

async function proxy(request: Request, service: string, path: string): Promise<Response> {
	const cfg = SERVICES[service];
	if (!cfg) return new Response('Unknown service', { status: 400 });

	const incoming = new URL(request.url);
	const safePath = path.split('/').filter(seg => seg !== '..' && seg !== '.').join('/');
	const target = new URL(safePath, cfg.baseUrl + '/');

	incoming.searchParams.forEach((v, k) => target.searchParams.set(k, v));

	const headers = new Headers();
	headers.set('Accept', request.headers.get('Accept') ?? 'application/json');

	if (cfg.type === 'x-api-key') {
		headers.set('X-Api-Key', cfg.key);
	} else if (cfg.type === 'query-apikey') {
		target.searchParams.set('apikey', cfg.key);
	} else if (cfg.type === 'basic') {
		headers.set('Authorization', 'Basic ' + btoa(`${cfg.user}:${cfg.pass}`));
	} else if (cfg.type === 'plex-token') {
		headers.set('X-Plex-Token', cfg.token);
	}

	const hasBody = request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH';
	const body = hasBody ? await request.arrayBuffer() : undefined;
	if (hasBody) headers.set('Content-Type', 'application/json');

	try {
		const upstream = await fetch(target.toString(), {
			method: request.method,
			headers,
			body: body ?? undefined,
			signal: AbortSignal.timeout(15_000)
		});
		
		return new Response(upstream.body, {
			status: upstream.status,
			headers: { 'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json' }
		});
	} catch (err) {
		return new Response(JSON.stringify({ error: 'upstream_unreachable', detail: String(err) }), {
			status: 502,
			headers: { 'Content-Type': 'application/json' }
		});
	}
}

export const GET: RequestHandler = ({ request, params }) =>
	proxy(request, params.service ?? '', params.path ?? '');

export const POST: RequestHandler = ({ request, params }) =>
	proxy(request, params.service ?? '', params.path ?? '');

export const PUT: RequestHandler = ({ request, params }) =>
	proxy(request, params.service ?? '', params.path ?? '');

export const DELETE: RequestHandler = ({ request, params }) =>
	proxy(request, params.service ?? '', params.path ?? '');
