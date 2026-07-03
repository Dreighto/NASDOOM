// NASDOOM BFF — service health probe (shared by GET /v1/health and CONTROL).
//
// Pings each of the eight upstreams in parallel with the cheapest reachable endpoint and
// returns a normalized rollup. Upstream-unreachable is the COMMON tailnet case (C7): a down
// service is reachable:false for its row, never a 500 for the whole call.

import { callUpstream, ALL_SERVICES, isConfigured } from './upstream';
import type { HealthResponse, ServiceHealth, ServiceId } from './types';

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
	jellyseerr: { path: '/api/v1/status', detail: (r) => str(get(r, 'version')) },
	// AdGuard Home admin status → version + running state.
	adguard: { path: '/control/status', detail: (r) => str(get(r, 'version')) },
	// Uptime Kuma has no simple JSON health; /metrics (basic-auth apikey) returns 200 when reachable.
	uptimekuma: { path: '/metrics' },
	// Gotify /version is public JSON → version string.
	gotify: { path: '/version', detail: (r) => str(get(r, 'version')) },
	// Glances REST — cheap CPU endpoint proves reachability (probe path tuned live once URL is set).
	glances: { path: '/api/4/cpu' },
	// Scrutiny health endpoint → { success: true }.
	scrutiny: { path: '/api/health' },
	// Portainer status → { Version }.
	portainer: { path: '/api/status', detail: (r) => str(get(r, 'Version')) }
};

export async function getHealth(): Promise<HealthResponse> {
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
	return {
		generatedAt: new Date().toISOString(),
		services,
		summary: {
			total: services.length,
			reachable,
			down: services.length - reachable - notConfigured,
			notConfigured
		}
	};
}
