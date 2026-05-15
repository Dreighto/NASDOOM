import { restartSonarr } from './sonarr.js';
import { restartRadarr } from './radarr.js';
import { restartSabnzbd } from './sabnzbd.js';
import { restartTautulli } from './tautulli.js';
import { restartProwlarr } from './prowlarr.js';

export type RestartableService = 'sonarr' | 'radarr' | 'sabnzbd' | 'tautulli' | 'prowlarr';

const RESTARTERS: Record<RestartableService, () => Promise<void>> = {
	sonarr: restartSonarr,
	radarr: restartRadarr,
	sabnzbd: restartSabnzbd,
	tautulli: restartTautulli,
	prowlarr: restartProwlarr
};

// Plex and Jellyseerr don't expose a restart API — omitted by design.
export function restartService(service: RestartableService): Promise<void> {
	return RESTARTERS[service]();
}
