const BASE = '/api/sonarr/api/v3';

export interface Image {
	coverType: string;
	url: string;
	remoteUrl: string;
}

export interface Season {
	seasonNumber: number;
	monitored: boolean;
	statistics?: {
		episodeFileCount: number;
		episodeCount: number;
		totalEpisodeCount: number;
		sizeOnDisk: number;
		percentOfEpisodes: number;
	};
}

export interface Series {
	id: number;
	title: string;
	sortTitle: string;
	status: string;
	overview: string;
	network: string;
	airTime: string;
	images: Image[];
	seasons: Season[];
	year: number;
	path: string;
	qualityProfileId: number;
	languageProfileId: number;
	seasonFolder: boolean;
	monitored: boolean;
	useSceneNumbering: boolean;
	runtime: number;
	tvdbId: number;
	tvRageId: number;
	tvMazeId: number;
	firstAired: string;
	seriesType: string;
	cleanTitle: string;
	imdbId: string;
	titleSlug: string;
	certification: string;
	genres: string[];
	tags: number[];
	added: string;
	ratings: { votes: number; value: number };
	statistics: {
		seasonCount: number;
		episodeFileCount: number;
		episodeCount: number;
		totalEpisodeCount: number;
		sizeOnDisk: number;
		percentOfEpisodes: number;
	};
}

export interface SeriesLookup {
	title: string;
	sortTitle: string;
	status: string;
	overview: string;
	network: string;
	airTime: string;
	images: Image[];
	seasons: Season[];
	year: number;
	qualityProfileId: number;
	languageProfileId: number;
	seasonFolder: boolean;
	monitored: boolean;
	useSceneNumbering: boolean;
	runtime: number;
	tvdbId: number;
	tvRageId: number;
	tvMazeId: number;
	firstAired: string;
	seriesType: string;
	cleanTitle: string;
	imdbId: string;
	titleSlug: string;
	certification: string;
	genres: string[];
	tags: number[];
	ratings: { votes: number; value: number };
	remotePoster: string;
}

export interface AddSeriesPayload {
	title: string;
	tvdbId: number;
	qualityProfileId: number;
	languageProfileId: number;
	titleSlug: string;
	images: Image[];
	seasons: Season[];
	path: string;
	monitored: boolean;
	seasonFolder: boolean;
	seriesType?: string;
	tags?: number[];
	addOptions?: {
		ignoreEpisodesWithFiles?: boolean;
		ignoreEpisodesWithoutFiles?: boolean;
		searchForMissingEpisodes?: boolean;
	};
}

export interface QueueItem {
	id: number;
	seriesId: number;
	episodeId: number;
	series: { id: number; title: string };
	episode: { id: number; title: string; episodeNumber: number; seasonNumber: number };
	quality: { quality: { id: number; name: string }; revision: { version: number } };
	size: number;
	title: string;
	sizeleft: number;
	timeleft: string;
	estimatedCompletionTime: string;
	status: string;
	trackedDownloadStatus: string;
	trackedDownloadState: string;
	statusMessages: { title: string; messages: string[] }[];
	downloadId: string;
	protocol: string;
	downloadClient: string;
	indexer: string;
	outputPath: string;
}

export interface QualityProfile {
	id: number;
	name: string;
	upgradeAllowed: boolean;
	cutoff: number;
	items: {
		id: number;
		name: string;
		quality?: { id: number; name: string; source: string; resolution: number };
		items: unknown[];
		allowed: boolean;
	}[];
	minFormatScore: number;
	cutoffFormatScore: number;
	formatItems: unknown[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const res = await fetch(`${BASE}${path}`, {
		headers: { 'Content-Type': 'application/json' },
		...init
	});
	if (!res.ok) throw new Error(`Sonarr ${init?.method ?? 'GET'} ${path} → ${res.status}`);
	if (res.status === 204 || res.headers.get('Content-Length') === '0') return undefined as T;
	return res.json() as Promise<T>;
}

export function getSeries(): Promise<Series[]> {
	return request<Series[]>('/series');
}

export function searchSeries(query: string): Promise<SeriesLookup[]> {
	return request<SeriesLookup[]>(`/series/lookup?term=${encodeURIComponent(query)}`);
}

export function addSeries(payload: AddSeriesPayload): Promise<Series> {
	return request<Series>('/series', {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

export function deleteSeries(id: number): Promise<void> {
	return request<void>(`/series/${id}`, { method: 'DELETE' });
}

interface SonarrQueueEnvelope {
	page: number;
	pageSize: number;
	totalRecords: number;
	records: QueueItem[];
}

export async function getQueue(): Promise<QueueItem[]> {
	const envelope = await request<SonarrQueueEnvelope>('/queue');
	return envelope.records ?? [];
}

export function triggerSearch(seriesId: number): Promise<void> {
	return request<void>('/command', {
		method: 'POST',
		body: JSON.stringify({ name: 'SeriesSearch', seriesId })
	});
}

export function getQualityProfiles(): Promise<QualityProfile[]> {
	return request<QualityProfile[]>('/qualityprofile');
}

export function restartSonarr(): Promise<void> {
	return request<void>('/system/restart', { method: 'POST', body: '{}' });
}

export interface Episode {
	id: number;
	seriesId: number;
	episodeFileId: number;
	seasonNumber: number;
	episodeNumber: number;
	title: string;
	airDate?: string;
	airDateUtc?: string;
	overview?: string;
	hasFile: boolean;
	monitored: boolean;
	absoluteEpisodeNumber?: number;
}

export function getEpisodes(seriesId: number): Promise<Episode[]> {
	return request<Episode[]>(`/episode?seriesId=${seriesId}`);
}
