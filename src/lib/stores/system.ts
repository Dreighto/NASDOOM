import { writable, type Writable } from 'svelte/store';
import { getSeries } from '$lib/api/sonarr';
import { getMovies } from '$lib/api/radarr';
import { getQueue as getSabQueue } from '$lib/api/sabnzbd';
import { getLibraries } from '$lib/api/plex';
import { getHomeStats } from '$lib/api/tautulli';

export type ServiceName = 'sonarr' | 'radarr' | 'sabnzbd' | 'plex' | 'tautulli';
export type HealthStatus = 'online' | 'offline' | 'unknown';
export type ServiceHealth = Record<ServiceName, HealthStatus>;

export const serviceHealth: Writable<ServiceHealth> = writable({
	sonarr: 'unknown',
	radarr: 'unknown',
	sabnzbd: 'unknown',
	plex: 'unknown',
	tautulli: 'unknown'
});

let pollingInterval: ReturnType<typeof setInterval> | null = null;

async function checkAll(): Promise<void> {
	const checks: [ServiceName, Promise<unknown>][] = [
		['sonarr', getSeries()],
		['radarr', getMovies()],
		['sabnzbd', getSabQueue()],
		['plex', getLibraries()],
		['tautulli', getHomeStats()]
	];

	const results = await Promise.allSettled(checks.map(([, p]) => p));

	serviceHealth.update((current) => {
		const next = { ...current };
		checks.forEach(([name], i) => {
			next[name] = results[i].status === 'fulfilled' ? 'online' : 'offline';
		});
		return next;
	});
}

export function startHealthPolling(): void {
	if (pollingInterval !== null) return;
	void checkAll();
	pollingInterval = setInterval(() => void checkAll(), 15_000);
}

export function stopHealthPolling(): void {
	if (pollingInterval === null) return;
	clearInterval(pollingInterval);
	pollingInterval = null;
}
