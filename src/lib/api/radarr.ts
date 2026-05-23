export interface RadarrMovie {
	id?: number;
	title: string;
	year: number;
	status: string;
	monitored: boolean;
	hasFile: boolean;
	sizeOnDisk?: number;
	qualityProfileId?: number;
	path?: string;
	images: Array<{ coverType: string; url: string; remoteUrl?: string }>;
}

export interface RadarrQueueItem {
	id: number;
	title: string;
	size: number;
	sizeleft: number;
	status: string;
	timeleft?: string;
}

export interface RadarrQualityProfile {
	id: number;
	name: string;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
	const response = await fetch(url, init);
	if (!response.ok) {
		throw new Error(`Radarr API request failed: ${response.statusText}`);
	}
	return response.json() as Promise<T>;
}

export async function getMovies(): Promise<RadarrMovie[]> {
	try {
		return await fetchJson<RadarrMovie[]>('/api/radarr/v3/movie');
	} catch (e) {
		console.error('getMovies failed:', e);
		return [];
	}
}

export async function lookupMovie(term: string): Promise<RadarrMovie[]> {
	if (!term.trim()) return [];
	try {
		return await fetchJson<RadarrMovie[]>(`/api/radarr/v3/movie/lookup?term=${encodeURIComponent(term)}`);
	} catch (e) {
		console.error('lookupMovie failed:', e);
		return [];
	}
}

export async function addMovie(movie: Partial<RadarrMovie>): Promise<RadarrMovie | null> {
	try {
		return await fetchJson<RadarrMovie>('/api/radarr/v3/movie', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(movie)
		});
	} catch (e) {
		console.error('addMovie failed:', e);
		return null;
	}
}

export async function getQueue(): Promise<{ records: RadarrQueueItem[] }> {
	try {
		return await fetchJson<{ records: RadarrQueueItem[] }>('/api/radarr/v3/queue');
	} catch (e) {
		console.error('getQueue failed:', e);
		return { records: [] };
	}
}

export async function getQualityProfiles(): Promise<RadarrQualityProfile[]> {
	try {
		return await fetchJson<RadarrQualityProfile[]>('/api/radarr/v3/qualityprofile');
	} catch (e) {
		console.error('getQualityProfiles failed:', e);
		return [];
	}
}

export async function updateMovie(id: number, movie: Partial<RadarrMovie>): Promise<RadarrMovie | null> {
	try {
		return await fetchJson<RadarrMovie>(`/api/radarr/v3/movie/${id}`, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(movie)
		});
	} catch (e) {
		console.error('updateMovie failed:', e);
		return null;
	}
}

export async function deleteMovie(id: number, deleteFiles = false): Promise<boolean> {
	try {
		const response = await fetch(`/api/radarr/v3/movie/${id}?deleteFiles=${deleteFiles}`, {
			method: 'DELETE'
		});
		return response.ok;
	} catch (e) {
		console.error('deleteMovie failed:', e);
		return false;
	}
}
