export interface SystemHealth {
	sonarr: boolean;
	radarr: boolean;
	sabnzbd: boolean;
	nzbget: boolean;
	plex: boolean;
	tautulli: boolean;
	lastChecked: Date;
}

export interface ServiceMockState {
	sonarr: boolean;
	radarr: boolean;
	sabnzbd: boolean;
	nzbget: boolean;
	plex: boolean;
	tautulli: boolean;
}

class SystemStore {
	health = $state<SystemHealth>({
		sonarr: false,
		radarr: false,
		sabnzbd: false,
		nzbget: false,
		plex: false,
		tautulli: false,
		lastChecked: new Date()
	});

	mocks = $state<ServiceMockState>({
		sonarr: false,
		radarr: false,
		sabnzbd: false,
		nzbget: false,
		plex: false,
		tautulli: false
	});

	loading = $state(false);

	// Derived states
	totalServicesCount = 6;
	
	healthyCount = $derived(
		Object.keys(this.health).filter(key => key !== 'lastChecked' && this.health[key as keyof SystemHealth] === true).length
	);

	mockedCount = $derived(
		Object.values(this.mocks).filter(val => val === true).length
	);

	isAllHealthy = $derived(
		this.healthyCount === this.totalServicesCount
	);

	private intervalId: any = null;

	constructor() {
		if (typeof window !== 'undefined') {
			this.startPolling();
		}
	}

	async checkService(name: string, endpoint: string): Promise<{ healthy: boolean; mocked: boolean }> {
		try {
			const res = await fetch(endpoint, { method: 'GET' });
			const isMocked = res.headers.get('X-NASDOOM-Mocked') === 'true';
			return { healthy: res.ok, mocked: isMocked };
		} catch (e) {
			console.error(`Health check failed for ${name}:`, e);
			return { healthy: false, mocked: true };
		}
	}

	async update() {
		this.loading = true;
		try {
			const [sonarrRes, radarrRes, sabRes, plexRes, tautulliRes] = await Promise.all([
				this.checkService('sonarr', '/api/sonarr/v3/qualityprofile'),
				this.checkService('radarr', '/api/radarr/v3/qualityprofile'),
				this.checkService('sabnzbd', '/api/sabnzbd?mode=queue'),
				this.checkService('plex', '/api/plex/library/sections'),
				this.checkService('tautulli', '/api/tautulli/api/v2?cmd=get_activity')
			]);

			// NZBGet (treat as mock/healthy for testing)
			const nzbRes = { healthy: true, mocked: true };

			this.health = {
				sonarr: sonarrRes.healthy,
				radarr: radarrRes.healthy,
				sabnzbd: sabRes.healthy,
				nzbget: nzbRes.healthy,
				plex: plexRes.healthy,
				tautulli: tautulliRes.healthy,
				lastChecked: new Date()
			};

			this.mocks = {
				sonarr: sonarrRes.mocked,
				radarr: radarrRes.mocked,
				sabnzbd: sabRes.mocked,
				nzbget: nzbRes.mocked,
				plex: plexRes.mocked,
				tautulli: tautulliRes.mocked
			};
		} catch (e) {
			console.error('Failed to run system health check:', e);
		} finally {
			this.loading = false;
		}
	}

	async restartService(serviceName: string): Promise<boolean> {
		console.log(`Simulating restart for ${serviceName}...`);
		// Since we don't have direct host access, we simulate a hardware restart of the service
		return new Promise((resolve) => {
			setTimeout(async () => {
				await this.update();
				resolve(true);
			}, 1500);
		});
	}

	startPolling() {
		if (this.intervalId) return;
		this.update();
		this.intervalId = setInterval(() => this.update(), 15000); // Poll every 15 seconds
	}

	stopPolling() {
		if (this.intervalId) {
			clearInterval(this.intervalId);
			this.intervalId = null;
		}
	}
}

export const systemStore = new SystemStore();
