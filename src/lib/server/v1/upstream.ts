// NASDOOM BFF — server-side upstream caller.
//
// The BFF runs server-side, so it talks to the eight upstreams DIRECTLY with the env
// keys (the same auth scheme the /api passthrough uses) — it does not round-trip through
// the client-facing proxy. Every v1 endpoint composes on top of callUpstream().
//
// Auth per service mirrors src/routes/api/[service]/[...path]/+server.ts:
//   x-api-key   → Sonarr / Radarr / Prowlarr / Jellyseerr
//   query-apikey→ SABnzbd / Tautulli
//   basic       → NZBGet
//   plex-token  → Plex

import {
	PLEX_URL,
	PLEX_TOKEN,
	SONARR_URL,
	SONARR_API_KEY,
	RADARR_URL,
	RADARR_API_KEY,
	PROWLARR_URL,
	PROWLARR_API_KEY,
	SABNZBD_URL,
	SABNZBD_API_KEY,
	NZBGET_URL,
	NZBGET_USER,
	NZBGET_PASS,
	TAUTULLI_URL,
	TAUTULLI_API_KEY,
	JELLYSEERR_URL,
	JELLYSEERR_API_KEY,
	ADGUARD_URL,
	ADGUARD_USER,
	ADGUARD_PASS,
	UPTIMEKUMA_URL,
	UPTIMEKUMA_API_KEY,
	GOTIFY_URL,
	GOTIFY_TOKEN,
	GLANCES_URL,
	SCRUTINY_URL,
	PORTAINER_URL,
	PORTAINER_API_KEY
} from '$env/static/private';
import type { ServiceId } from './types';

type Auth =
	| { type: 'x-api-key'; key: string }
	| { type: 'query-apikey'; key: string }
	| { type: 'basic'; user: string; pass: string }
	| { type: 'plex-token'; token: string }
	| { type: 'header'; name: string; key: string }
	| { type: 'none' };

interface ServiceCfg {
	baseUrl: string;
	auth: Auth;
}

const SERVICES: Record<ServiceId, ServiceCfg> = {
	plex: { baseUrl: PLEX_URL, auth: { type: 'plex-token', token: PLEX_TOKEN } },
	sonarr: { baseUrl: SONARR_URL, auth: { type: 'x-api-key', key: SONARR_API_KEY } },
	radarr: { baseUrl: RADARR_URL, auth: { type: 'x-api-key', key: RADARR_API_KEY } },
	prowlarr: { baseUrl: PROWLARR_URL, auth: { type: 'x-api-key', key: PROWLARR_API_KEY } },
	sabnzbd: { baseUrl: SABNZBD_URL, auth: { type: 'query-apikey', key: SABNZBD_API_KEY } },
	nzbget: { baseUrl: NZBGET_URL, auth: { type: 'basic', user: NZBGET_USER, pass: NZBGET_PASS } },
	tautulli: { baseUrl: TAUTULLI_URL, auth: { type: 'query-apikey', key: TAUTULLI_API_KEY } },
	jellyseerr: { baseUrl: JELLYSEERR_URL, auth: { type: 'x-api-key', key: JELLYSEERR_API_KEY } },
	// AdGuard Home admin API — HTTP basic auth (the login user/pass).
	adguard: {
		baseUrl: ADGUARD_URL,
		auth: { type: 'basic', user: ADGUARD_USER, pass: ADGUARD_PASS }
	},
	// Uptime Kuma — its /metrics + push API use basic auth with the API key as the password
	// (username ignored), which is why it survives login-password changes.
	uptimekuma: {
		baseUrl: UPTIMEKUMA_URL,
		auth: { type: 'basic', user: '', pass: UPTIMEKUMA_API_KEY }
	},
	// Gotify — token via the X-Gotify-Key header (client token for reads / app token for sends).
	gotify: {
		baseUrl: GOTIFY_URL,
		auth: { type: 'header', name: 'X-Gotify-Key', key: GOTIFY_TOKEN }
	},
	// Glances — system vitals REST API. Usually open (no auth); add basic later if you secured it.
	glances: { baseUrl: GLANCES_URL, auth: { type: 'none' } },
	// Scrutiny — disk SMART health API. Usually open.
	scrutiny: { baseUrl: SCRUTINY_URL, auth: { type: 'none' } },
	// Portainer — container mgmt. API key via the X-API-Key header.
	portainer: {
		baseUrl: PORTAINER_URL,
		auth: { type: 'header', name: 'X-API-Key', key: PORTAINER_API_KEY }
	}
};

export const ALL_SERVICES: ServiceId[] = Object.keys(SERVICES) as ServiceId[];

/** Whether a service has a URL in env. NZBGet, for example, is wired but currently dormant. */
export function isConfigured(service: ServiceId): boolean {
	return !!SERVICES[service].baseUrl;
}

export interface UpstreamResult {
	ok: boolean;
	/** HTTP status, or 0 on transport failure (timeout / unreachable) */
	status: number;
	ms: number;
	json?: unknown;
	text?: string;
	error?: string;
}

export interface UpstreamInit {
	method?: string;
	query?: Record<string, string>;
	body?: unknown;
	timeoutMs?: number;
	accept?: string;
}

/** Low-level upstream call with auth injection, timeout, and a normalized result. */
export async function callUpstream(
	service: ServiceId,
	path: string,
	init: UpstreamInit = {}
): Promise<UpstreamResult> {
	const cfg = SERVICES[service];
	if (!cfg.baseUrl) return { ok: false, status: 0, ms: 0, error: 'not_configured' };
	const start = performance.now();
	try {
		const url = new URL(path.replace(/^\//, ''), cfg.baseUrl.replace(/\/?$/, '/'));
		if (init.query) for (const [k, v] of Object.entries(init.query)) url.searchParams.set(k, v);

		const headers = new Headers({ Accept: init.accept ?? 'application/json' });
		switch (cfg.auth.type) {
			case 'x-api-key':
				headers.set('X-Api-Key', cfg.auth.key);
				break;
			case 'query-apikey':
				url.searchParams.set('apikey', cfg.auth.key);
				break;
			case 'plex-token':
				headers.set('X-Plex-Token', cfg.auth.token);
				break;
			case 'header':
				headers.set(cfg.auth.name, cfg.auth.key);
				break;
			case 'none':
				break;
			case 'basic':
				headers.set(
					'Authorization',
					'Basic ' + Buffer.from(`${cfg.auth.user}:${cfg.auth.pass}`).toString('base64')
				);
				break;
		}

		const hasBody = init.body !== undefined;
		if (hasBody) headers.set('Content-Type', 'application/json');

		const res = await fetch(url, {
			method: init.method ?? 'GET',
			headers,
			body: hasBody ? JSON.stringify(init.body) : undefined,
			signal: AbortSignal.timeout(init.timeoutMs ?? 8000)
		});

		const ms = Math.round(performance.now() - start);
		const result: UpstreamResult = { ok: res.ok, status: res.status, ms };
		const ct = res.headers.get('content-type') ?? '';
		if (ct.includes('json')) {
			try {
				result.json = await res.json();
			} catch {
				/* tolerate non-JSON body */
			}
		} else {
			result.text = await res.text();
		}
		if (!res.ok) result.error = `HTTP ${res.status}`;
		return result;
	} catch (e) {
		return {
			ok: false,
			status: 0,
			ms: Math.round(performance.now() - start),
			error: e instanceof Error ? e.message : String(e)
		};
	}
}
