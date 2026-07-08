export type RestartableService = 'sonarr' | 'radarr' | 'sabnzbd' | 'tautulli' | 'prowlarr';

// Calls the real POST /v1/control/restart/{service} route, not the per-service restartX()
// helpers below it in this repo's history — those go through the browser-facing read-only
// /api/[service]/[...path] passthrough proxy, which always 405s on a write (the proxy is
// deliberately GET-only per its own routing comment). This is the same intentional /v1
// endpoint the native iOS app uses.
export async function restartService(service: RestartableService): Promise<void> {
	const res = await fetch(`/v1/control/restart/${service}`, { method: 'POST' });
	if (!res.ok) {
		const body = await res.json().catch(() => ({}));
		throw new Error(body?.error ?? `restart ${service} → ${res.status}`);
	}
}

// Plex and Jellyseerr don't expose a restart API — omitted by design.
