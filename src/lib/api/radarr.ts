export interface Image {
	coverType: string;
	url: string;
	remoteUrl?: string;
}

export interface Rating {
	votes: number;
	value: number;
}

export interface QualityProfile {
	id: number;
	name: string;
	upgradeAllowed: boolean;
	cutoff: number;
	items: QualityProfileItem[];
}

export interface QualityProfileItem {
	id: number;
	name: string;
	quality?: {
		id: number;
		name: string;
		source: string;
		resolution: number;
	};
	items: QualityProfileItem[];
	allowed: boolean;
}

export interface MovieFile {
	id: number;
	movieId: number;
	relativePath: string;
	path: string;
	size: number;
	dateAdded: string;
	quality: {
		quality: { id: number; name: string; source: string; resolution: number };
		revision: { version: number; real: number; isRepack: boolean };
	};
}

export interface Movie {
	id: number;
	title: string;
	originalTitle: string;
	sortTitle: string;
	status: string;
	overview: string;
	inCinemas?: string;
	physicalRelease?: string;
	digitalRelease?: string;
	images: Image[];
	year: number;
	path: string;
	qualityProfileId: number;
	hasFile: boolean;
	monitored: boolean;
	minimumAvailability: string;
	isAvailable: boolean;
	folderName: string;
	runtime: number;
	cleanTitle: string;
	imdbId?: string;
	tmdbId: number;
	titleSlug: string;
	genres: string[];
	tags: number[];
	added: string;
	ratings: Rating;
	movieFile?: MovieFile;
	sizeOnDisk: number;
}

export interface MovieLookup {
	title: string;
	originalTitle: string;
	sortTitle: string;
	status: string;
	overview: string;
	inCinemas?: string;
	physicalRelease?: string;
	digitalRelease?: string;
	images: Image[];
	year: number;
	runtime: number;
	cleanTitle: string;
	imdbId?: string;
	tmdbId: number;
	titleSlug: string;
	genres: string[];
	ratings: Rating;
	remotePoster?: string;
}

export interface AddMoviePayload {
	title: string;
	tmdbId: number;
	qualityProfileId: number;
	titleSlug: string;
	images: Image[];
	year: number;
	rootFolderPath: string;
	monitored: boolean;
	minimumAvailability: string;
	addOptions?: {
		searchForMovie?: boolean;
	};
}

export interface QueueItem {
	id: number;
	movieId: number;
	movie?: Movie;
	title: string;
	size: number;
	sizeleft: number;
	timeleft?: string;
	estimatedCompletionTime?: string;
	status: string;
	trackedDownloadStatus: string;
	trackedDownloadState: string;
	statusMessages: Array<{ title: string; messages: string[] }>;
	downloadId?: string;
	protocol: string;
	downloadClient?: string;
	indexer?: string;
	outputPath?: string;
	errorMessage?: string;
}

const BASE = '/api/radarr/api/v3';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const res = await fetch(`${BASE}${path}`, {
		headers: { 'Content-Type': 'application/json' },
		...init
	});
	if (!res.ok) throw new Error(`Radarr ${init?.method ?? 'GET'} ${path} → ${res.status}`);
	if (res.status === 204 || res.headers.get('Content-Length') === '0') return undefined as T;
	return res.json() as Promise<T>;
}

export function getMovies(): Promise<Movie[]> {
	return request<Movie[]>('/movie');
}

export function searchMovies(query: string): Promise<MovieLookup[]> {
	return request<MovieLookup[]>(`/movie/lookup?term=${encodeURIComponent(query)}`);
}

export function addMovie(payload: AddMoviePayload): Promise<Movie> {
	return request<Movie>('/movie', { method: 'POST', body: JSON.stringify(payload) });
}

export function deleteMovie(id: number): Promise<void> {
	return request<void>(`/movie/${id}`, { method: 'DELETE' });
}

interface RadarrQueueEnvelope {
	page: number;
	pageSize: number;
	totalRecords: number;
	records: QueueItem[];
}

export async function getQueue(): Promise<QueueItem[]> {
	const envelope = await request<RadarrQueueEnvelope>('/queue');
	return envelope.records ?? [];
}

export function triggerSearch(movieId: number): Promise<void> {
	return request<void>('/command', {
		method: 'POST',
		body: JSON.stringify({ name: 'MoviesSearch', movieIds: [movieId] })
	});
}

export function getQualityProfiles(): Promise<QualityProfile[]> {
	return request<QualityProfile[]>('/qualityprofile');
}

export function restartRadarr(): Promise<void> {
	return request<void>('/system/restart', { method: 'POST', body: '{}' });
}
