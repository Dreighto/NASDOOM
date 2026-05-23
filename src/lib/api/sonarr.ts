export interface SonarrSeries {
	id?: number;
	title: string;
	year: number;
	status: string;
	monitored: boolean;
	qualityProfileId?: number;
	path?: string;
	statistics?: {
		seasonCount: number;
		episodeFileCount: number;
		episodeCount: number;
		sizeOnDisk: number;
	};
	images: Array<{ coverType: string; url: string; remoteUrl?: string }>;
}

export interface SonarrEpisode {
	id: number;
	seriesId: number;
	seasonNumber: number;
	episodeNumber: number;
	title: string;
	airDate?: string;
	hasFile: boolean;
	monitored: boolean;
}

export interface QualityProfile {
	id: number;
	name: string;
}

export interface SonarrQueueItem {
	id: number;
	title: string;
	size: number;
	sizeleft: number;
	status: string;
	timeleft?: string;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
	const response = await fetch(url, init);
	if (!response.ok) {
		throw new Error(`Sonarr API request failed: ${response.statusText}`);
	}
	return response.json() as Promise<T>;
}

export async function getSeries(): Promise<SonarrSeries[]> {
	try {
		return await fetchJson<SonarrSeries[]>('/api/sonarr/v3/series');
	} catch (e) {
		console.error('getSeries failed:', e);
		return [];
	}
}

export async function lookupSeries(term: string): Promise<SonarrSeries[]> {
	if (!term.trim()) return [];
	try {
		return await fetchJson<SonarrSeries[]>(`/api/sonarr/v3/series/lookup?term=${encodeURIComponent(term)}`);
	} catch (e) {
		console.error('lookupSeries failed:', e);
		return [];
	}
}

export async function addSeries(series: Partial<SonarrSeries>): Promise<SonarrSeries | null> {
	try {
		return await fetchJson<SonarrSeries>('/api/sonarr/v3/series', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(series)
		});
	} catch (e) {
		console.error('addSeries failed:', e);
		return null;
	}
}

export async function getEpisodes(seriesId: number): Promise<SonarrEpisode[]> {
	try {
		return await fetchJson<SonarrEpisode[]>(`/api/sonarr/v3/episode?seriesId=${seriesId}`);
	} catch (e) {
		console.error('getEpisodes failed:', e);
		return [];
	}
}

export async function getQualityProfiles(): Promise<QualityProfile[]> {
	try {
		return await fetchJson<QualityProfile[]>('/api/sonarr/v3/qualityprofile');
	} catch (e) {
		console.error('getQualityProfiles failed:', e);
		return [];
	}
}

export async function getQueue(): Promise<{ records: SonarrQueueItem[] }> {
	try {
		return await fetchJson<{ records: SonarrQueueItem[] }>('/api/sonarr/v3/queue');
	} catch (e) {
		console.error('getQueue failed:', e);
		return { records: [] };
	}
}

export async function updateSeries(id: number, series: Partial<SonarrSeries>): Promise<SonarrSeries | null> {
	try {
		return await fetchJson<SonarrSeries>(`/api/sonarr/v3/series/${id}`, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(series)
		});
	} catch (e) {
		console.error('updateSeries failed:', e);
		return null;
	}
}

export async function deleteSeries(id: number, deleteFiles = false): Promise<boolean> {
	try {
		const response = await fetch(`/api/sonarr/v3/series/${id}?deleteFiles=${deleteFiles}`, {
			method: 'DELETE'
		});
		return response.ok;
	} catch (e) {
		console.error('deleteSeries failed:', e);
		return false;
	}
}
