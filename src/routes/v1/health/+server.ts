// GET /v1/health — the BFF harness proof.
//
// Pings each of the eight upstreams in parallel with the cheapest reachable endpoint,
// returns a normalized health rollup. This is step 1 of the backend build: it proves the
// whole spine end-to-end (server-side auth injection, parallel fan-out, the envelope, a
// typed response) before any real surface endpoint lands.
//
// Upstream-unreachable is the COMMON tailnet case (00-backend-blueprint C7): a service
// being down returns reachable:false for that row, never a 500 for the whole call.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { callUpstream, ALL_SERVICES, isConfigured } from '$lib/server/v1/upstream';
import type { HealthResponse, ServiceHealth, ServiceId } from '$lib/server/v1/types';

interface Probe {
	path: string;
	query?: Record<string, string>;
	/** pull a version/identity string out of a successful response, when present */
	detail?: (r: unknown) => string | undefined;
}

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

const PROBES: Record<ServiceId, Probe> = {
	plex: { path: '/identity', detail: (r) => str(get(get(r, 'MediaContainer'), 'version')) },
	sonarr: { path: '/api/v3/system/status', detail: (r) => str(get(r, 'version')) },
	radarr: { path: '/api/v3/system/status', detail: (r) => str(get(r, 'version')) },
	prowlarr: { path: '/api/v1/system/status', detail: (r) => str(get(r, 'version')) },
	sabnzbd: {
		path: '/api',
		query: { mode: 'version', output: 'json' },
		detail: (r) => str(get(r, 'version'))
	},
	nzbget: { path: '/jsonrpc/version', detail: (r) => str(get(r, 'result')) },
	tautulli: { path: '/api/v2', query: { cmd: 'arnold' } },
	jellyseerr: { path: '/api/v1/status', detail: (r) => str(get(r, 'version')) }
};

export const GET: RequestHandler = async () => {
	const services = await Promise.all(
		ALL_SERVICES.map(async (id): Promise<ServiceHealth> => {
			const probe = PROBES[id];
			const r = await callUpstream(id, probe.path, { query: probe.query, timeoutMs: 6000 });
			return {
				id,
				configured: isConfigured(id),
				reachable: r.ok,
				ms: r.ok ? r.ms : null,
				detail: r.ok ? probe.detail?.(r.json) : undefined,
				error: r.ok ? undefined : r.error
			};
		})
	);

	const reachable = services.filter((s) => s.reachable).length;
	const notConfigured = services.filter((s) => !s.configured).length;
	const body: HealthResponse = {
		generatedAt: new Date().toISOString(),
		services,
		summary: {
			total: services.length,
			reachable,
			down: services.length - reachable - notConfigured,
			notConfigured
		}
	};
	return json(body);
};
