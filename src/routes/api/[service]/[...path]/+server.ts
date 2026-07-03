import type { RequestHandler } from '@sveltejs/kit';
import {
	SONARR_URL,
	SONARR_API_KEY,
	RADARR_URL,
	RADARR_API_KEY,
	SABNZBD_URL,
	SABNZBD_API_KEY,
	NZBGET_URL,
	NZBGET_USER,
	NZBGET_PASS,
	PLEX_URL,
	PLEX_TOKEN,
	TAUTULLI_URL,
	TAUTULLI_API_KEY,
	PROWLARR_URL,
	PROWLARR_API_KEY,
	JELLYSEERR_URL,
	JELLYSEERR_API_KEY
} from '$env/static/private';

type ServiceConfig =
	| { type: 'x-api-key'; baseUrl: string; key: string }
	| { type: 'query-apikey'; baseUrl: string; key: string }
	| { type: 'basic'; baseUrl: string; user: string; pass: string }
	| { type: 'plex-token'; baseUrl: string; token: string };

const SERVICES: Record<string, ServiceConfig> = {
	sonarr: { type: 'x-api-key', baseUrl: SONARR_URL, key: SONARR_API_KEY },
	radarr: { type: 'x-api-key', baseUrl: RADARR_URL, key: RADARR_API_KEY },
	sabnzbd: { type: 'query-apikey', baseUrl: SABNZBD_URL, key: SABNZBD_API_KEY },
	nzbget: { type: 'basic', baseUrl: NZBGET_URL, user: NZBGET_USER, pass: NZBGET_PASS },
	plex: { type: 'plex-token', baseUrl: PLEX_URL, token: PLEX_TOKEN },
	tautulli: { type: 'query-apikey', baseUrl: TAUTULLI_URL, key: TAUTULLI_API_KEY },
	prowlarr: { type: 'x-api-key', baseUrl: PROWLARR_URL, key: PROWLARR_API_KEY },
	jellyseerr: { type: 'x-api-key', baseUrl: JELLYSEERR_URL, key: JELLYSEERR_API_KEY }
};

/** Strip credential-bearing query params from anything we echo back to the client. */
function redact(s: string): string {
	return s.replace(
		/([?&](?:apikey|api_key|token|X-Plex-Token|passkey|pass|secret|auth|key))=[^&\s"']*/gi,
		'$1=REDACTED'
	);
}

/**
 * Destructive upstreams reachable via GET (SAB uses query-verbs) or dangerous paths — denied even
 * on the read-only passthrough. The app never uses /api/*; this surface is debug/ops-only.
 */
function isDenied(service: string, path: string, params: URLSearchParams): boolean {
	const p = path.toLowerCase();
	if (
		service === 'plex' &&
		(p.includes('emptytrash') || p.endsWith('/trash') || p.includes('/delete'))
	)
		return true;
	if (service === 'sabnzbd') {
		const mode = (params.get('mode') ?? '').toLowerCase();
		const name = (params.get('name') ?? '').toLowerCase();
		if (mode === 'delete' || name === 'delete' || name === 'delete_all' || mode === 'shutdown')
			return true;
	}
	// Tautulli's whole API is GET query-verb driven (?cmd=), so GET-only doesn't protect it. Deny any
	// destructive/mutating command — delete_* (history/user/library/caches), restart, update, etc.
	if (service === 'tautulli') {
		const cmd = (params.get('cmd') ?? '').toLowerCase();
		if (
			cmd.startsWith('delete') ||
			cmd === 'restart' ||
			cmd === 'update' ||
			cmd === 'terminate_session'
		)
			return true;
	}
	return false;
}

async function proxy(request: Request, service: string, path: string): Promise<Response> {
	const cfg = SERVICES[service];
	if (!cfg) return new Response('Unknown service', { status: 400 });

	const incoming = new URL(request.url);
	const safePath = path
		.split('/')
		.filter((seg) => seg !== '..' && seg !== '.')
		.join('/');
	if (isDenied(service, safePath, incoming.searchParams)) {
		return new Response(
			JSON.stringify({ error: 'denied', detail: 'destructive upstream action — use the /v1 API' }),
			{
				status: 403,
				headers: { 'Content-Type': 'application/json' }
			}
		);
	}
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

	try {
		const upstream = await fetch(target.toString(), {
			method: 'GET',
			headers,
			signal: AbortSignal.timeout(15_000)
		});

		return new Response(upstream.body, {
			status: upstream.status,
			headers: { 'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json' }
		});
	} catch (err) {
		// redact: undici embeds the full URL (incl. ?apikey=) in transport errors
		return new Response(
			JSON.stringify({ error: 'upstream_unreachable', detail: redact(String(err)) }),
			{
				status: 502,
				headers: { 'Content-Type': 'application/json' }
			}
		);
	}
}

// READ-ONLY passthrough: the iOS app uses /v1 exclusively; this surface exists for tailnet
// debugging/ops reads. Writes must go through the intentional /v1 endpoints (audit 2026-07-01).
export const GET: RequestHandler = ({ request, params }) =>
	proxy(request, params.service ?? '', params.path ?? '');
