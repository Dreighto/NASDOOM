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
	return (mc.Metadata ?? mc.Directory ?? []) as T[];
}

async function plexFetch(path: string): Promise<Record<string, unknown>> {
	const res = await fetch(path, { headers: HEADERS });
	if (!res.ok) throw new Error(`Plex GET ${path} → ${res.status}`);
	return res.json() as Promise<Record<string, unknown>>;
}

export async function getLibraries(): Promise<PlexLibrary[]> {
	return unwrap<PlexLibrary>(await plexFetch('/api/plex/library/sections'));
}

export async function getWatchHistory(): Promise<PlexHistoryItem[]> {
	return unwrap<PlexHistoryItem>(await plexFetch('/api/plex/status/sessions/history/all'));
}

export async function getUnwatched(sectionId: string): Promise<PlexMediaItem[]> {
	return unwrap<PlexMediaItem>(
		await plexFetch(`/api/plex/library/sections/${sectionId}/unwatched`)
	);
}

export async function getActiveSessions(): Promise<PlexSession[]> {
	return unwrap<PlexSession>(await plexFetch('/api/plex/status/sessions'));
}
