export interface PlexSection {
	key: string;
	type: 'movie' | 'show' | 'artist' | 'photo';
	title: string;
}

export interface PlexSession {
	sessionKey: string;
	title: string;
	type: 'movie' | 'episode' | 'track';
	grandparentTitle?: string; // TV Show title
	parentTitle?: string; // Season title
	user: {
		title: string;
	};
	Player: {
		state: 'playing' | 'paused' | 'buffering';
	};
}

export interface PlexContainerResponse<T> {
	MediaContainer: T;
}

async function fetchJson<T>(url: string): Promise<T> {
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`Plex API failed: ${response.statusText}`);
	}
	return response.json() as Promise<T>;
}

export async function getLibraries(): Promise<PlexSection[]> {
	try {
		const res = await fetchJson<PlexContainerResponse<{ Directory: PlexSection[] }>>('/api/plex/library/sections');
		return res?.MediaContainer?.Directory || [];
	} catch (e) {
		console.error('Plex getLibraries failed:', e);
		return [];
	}
}

export async function getSessions(): Promise<PlexSession[]> {
	try {
		const res = await fetchJson<PlexContainerResponse<{ Metadata: PlexSession[] }>>('/api/plex/status/sessions');
		return res?.MediaContainer?.Metadata || [];
	} catch (e) {
		console.error('Plex getSessions failed:', e);
		return [];
	}
}
