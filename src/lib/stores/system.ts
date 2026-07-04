import { writable, type Writable } from 'svelte/store';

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

// Lightweight ping endpoints — tiny responses, no full dataset fetches
const PING: Record<ServiceName, string> = {
	sonarr: '/api/sonarr/api/v3/system/status',
	radarr: '/api/radarr/api/v3/system/status',
	sabnzbd: '/api/sabnzbd/api?mode=version&output=json',
	plex: '/api/plex/identity',
	tautulli: '/api/tautulli/api/v2?cmd=get_server_info'
};

async function ping(url: string): Promise<boolean> {
	try {
		const res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
		return res.ok;
	} catch {
		return false;
	}
}

async function checkAll(): Promise<void> {
	const names = Object.keys(PING) as ServiceName[];
	const results = await Promise.all(names.map((n) => ping(PING[n])));
	serviceHealth.update((current) => {
		const next = { ...current };
		names.forEach((name, i) => {
			next[name] = results[i] ? 'online' : 'offline';
		});
		return next;
	});
}

let pollingInterval: ReturnType<typeof setInterval> | null = null;

function startInterval(): void {
	if (pollingInterval !== null) return;
	void checkAll();
	pollingInterval = setInterval(() => void checkAll(), 15_000);
}

function stopInterval(): void {
	if (pollingInterval === null) return;
	clearInterval(pollingInterval);
	pollingInterval = null;
}

function onVisibility(): void {
	if (document.hidden) {
		stopInterval();
	} else {
		void checkAll();
		startInterval();
	}
}

let listening = false;

export function startHealthPolling(): void {
	startInterval();
	if (!listening) {
		document.addEventListener('visibilitychange', onVisibility);
		listening = true;
	}
}

export function stopHealthPolling(): void {
	stopInterval();
	if (listening) {
		document.removeEventListener('visibilitychange', onVisibility);
		listening = false;
	}
}
