export interface PlexLibrary {
	key: string;
	title: string;
	type: string;
	agent: string;
	scanner: string;
	language: string;
	uuid: string;
	updatedAt: number;
	createdAt: number;
	scannedAt: number;
	content: boolean;
	directory: boolean;
	contentChangedAt: number;
	hidden: number;
	Location: Array<{ id: number; path: string }>;
}

export interface PlexHistoryItem {
	historyKey: string;
	key: string;
	ratingKey: string;
	librarySectionID: string;
	parentKey?: string;
	grandparentKey?: string;
	title: string;
	parentTitle?: string;
	grandparentTitle?: string;
	type: string;
	thumb?: string;
	parentThumb?: string;
	grandparentThumb?: string;
	grandparentArt?: string;
	index?: number;
	parentIndex?: number;
	originallyAvailableAt?: string;
	viewedAt: number;
	accountID: number;
	deviceID: number;
}

export interface PlexMediaItem {
	ratingKey: string;
	key: string;
	guid: string;
	type: string;
	title: string;
	titleSort?: string;
	originalTitle?: string;
	summary?: string;
	rating?: number;
	audienceRating?: number;
	year?: number;
	thumb?: string;
	art?: string;
	duration?: number;
	originallyAvailableAt?: string;
	addedAt: number;
	updatedAt: number;
	viewCount?: number;
	lastViewedAt?: number;
}

export interface PlexSession {
	ratingKey: string;
	key: string;
	guid: string;
	type: string;
	title: string;
	grandparentTitle?: string;
	parentTitle?: string;
	summary?: string;
	thumb?: string;
	art?: string;
	duration: number;
	viewOffset: number;
	User: { id: string; title: string; thumb?: string };
	Player: {
		address: string;
		device: string;
		machineIdentifier: string;
		model?: string;
		platform: string;
		platformVersion?: string;
		product: string;
		profile?: string;
		state: string;
		title: string;
		version?: string;
		local: boolean;
		relayed: boolean;
		secure: boolean;
	};
	Session: { id: string; bandwidth: number; location: string };
}

const HEADERS = { Accept: 'application/json' };

function unwrap<T>(container: Record<string, unknown>): T[] {
	const mc = container.MediaContainer as Record<string, unknown> | undefined;
	if (!mc) return [];
	return ((mc.Metadata ?? mc.Directory ?? []) as T[]);
}

export async function getLibraries(): Promise<PlexLibrary[]> {
	const res = await fetch('/api/plex/library/sections', { headers: HEADERS });
	return unwrap<PlexLibrary>(await res.json());
}

export async function getWatchHistory(): Promise<PlexHistoryItem[]> {
	const res = await fetch('/api/plex/status/sessions/history/all', { headers: HEADERS });
	return unwrap<PlexHistoryItem>(await res.json());
}

export async function getUnwatched(sectionId: string): Promise<PlexMediaItem[]> {
	const res = await fetch(`/api/plex/library/sections/${sectionId}/unwatched`, { headers: HEADERS });
	return unwrap<PlexMediaItem>(await res.json());
}

export async function getActiveSessions(): Promise<PlexSession[]> {
	const res = await fetch('/api/plex/status/sessions', { headers: HEADERS });
	return unwrap<PlexSession>(await res.json());
}
