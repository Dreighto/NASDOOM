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

export async function getMovies(): Promise<Movie[]> {
	const res = await fetch('/api/radarr/movie');
	return res.json() as Promise<Movie[]>;
}

export async function searchMovies(query: string): Promise<MovieLookup[]> {
	const res = await fetch(`/api/radarr/movie/lookup?term=${encodeURIComponent(query)}`);
	return res.json() as Promise<MovieLookup[]>;
}

export async function addMovie(payload: AddMoviePayload): Promise<Movie> {
	const res = await fetch('/api/radarr/movie', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(payload)
	});
	return res.json() as Promise<Movie>;
}

export async function deleteMovie(id: number): Promise<void> {
	await fetch(`/api/radarr/movie/${id}`, { method: 'DELETE' });
}

export async function getQueue(): Promise<QueueItem[]> {
	const res = await fetch('/api/radarr/queue');
	return res.json() as Promise<QueueItem[]>;
}

export async function triggerSearch(movieId: number): Promise<void> {
	await fetch('/api/radarr/command', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ name: 'MoviesSearch', movieIds: [movieId] })
	});
}

export async function getQualityProfiles(): Promise<QualityProfile[]> {
	const res = await fetch('/api/radarr/qualityprofile');
	return res.json() as Promise<QualityProfile[]>;
}
