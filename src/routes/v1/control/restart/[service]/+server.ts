// POST /v1/control/restart/{service} — restart an arr/media service via its system API.
//
// Calls callUpstream() directly (absolute URL + injected API key) rather than the
// src/lib/api/*.ts restart helpers — those use a relative-path `fetch('/api/{service}/...')`
// designed for the browser-facing /api/[service]/[...path] passthrough proxy, which has no
// origin to resolve against when invoked from a server route handler's bare global fetch.
// Every one of the five restart helpers (sonarr/radarr/sabnzbd/prowlarr/tautulli) has this bug —
// confirmed live: all 4 Tautulli analytics calls from the sibling route failed silently the same
// way. This route never delegates to them.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { callUpstream } from '$lib/server/v1/upstream';
import { jsonError } from '$lib/server/v1/envelope';
import type { ServiceId } from '$lib/server/v1/types';

type RestartableService = 'sonarr' | 'radarr' | 'sabnzbd' | 'tautulli' | 'prowlarr';
const VALID_SERVICES: RestartableService[] = [
	'sonarr',
	'radarr',
	'sabnzbd',
	'tautulli',
	'prowlarr'
];

async function restart(service: RestartableService): Promise<{ ok: boolean; error?: string }> {
	let r;
	switch (service) {
		case 'sonarr':
		case 'radarr':
			r = await callUpstream(service as ServiceId, '/api/v3/system/restart', { method: 'POST' });
			break;
		case 'prowlarr':
			r = await callUpstream('prowlarr', '/api/v1/system/restart', { method: 'POST' });
			break;
		case 'sabnzbd':
			r = await callUpstream('sabnzbd', '/api', { query: { mode: 'restart', output: 'json' } });
			break;
		case 'tautulli':
			r = await callUpstream('tautulli', '/api/v2', { query: { cmd: 'restart', output: 'json' } });
			break;
	}
	return { ok: r.ok, error: r.ok ? undefined : r.error };
}

export const POST: RequestHandler = async ({ params }) => {
	const svc = params.service as RestartableService;
	if (!VALID_SERVICES.includes(svc)) {
		return jsonError('invalid_service', `Unknown or non-restartable service: ${svc}`, 400);
	}
	try {
		const result = await restart(svc);
		if (!result.ok) return jsonError('restart_failed', result.error ?? 'upstream rejected', 502);
		return json({ ok: true, service: svc });
	} catch (e) {
		return jsonError('restart_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
