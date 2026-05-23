import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';

// In-memory cache for library counts to prevent overloading the Tailscale connection
interface LibrarySummaryCache {
	moviesCount: number;
	showsCount: number;
	episodesCount: number;
	timestamp: number;
}

let cache: LibrarySummaryCache | null = null;
let isFetching = false; // Prevent concurrent background fetches
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes cache TTL

async function fetchLibrarySummaryDirectly(sonarrUrl: string, sonarrKey: string, radarrUrl: string, radarrKey: string) {
	let moviesCount = 842;
	let showsCount = 148;
	let episodesCount = 12450;

	try {
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), 30000); // Generous 30-second timeout

		const [sonarrRes, radarrRes] = await Promise.all([
			fetch(`${sonarrUrl}/api/v3/series`, {
				headers: { 'X-Api-Key': sonarrKey || '' },
				signal: controller.signal
			}),
			fetch(`${radarrUrl}/api/v3/movie`, {
				headers: { 'X-Api-Key': radarrKey || '' },
				signal: controller.signal
			})
		]);

		clearTimeout(timeoutId);

		if (sonarrRes.ok) {
			const series = await sonarrRes.json() as any[];
			showsCount = series.length;
			episodesCount = series.reduce((sum: number, show: any) => {
				return sum + (show.statistics?.episodeCount || 0);
			}, 0);
		}

		if (radarrRes.ok) {
			const movies = await radarrRes.json() as any[];
			moviesCount = movies.length;
		}

		return { moviesCount, showsCount, episodesCount };
	} catch (e) {
		console.error('Failed to fetch library summary from live servers:', e);
		return null;
	}
}

export const GET: RequestHandler = async () => {
	const sonarrUrl = env.SONARR_URL;
	const sonarrKey = env.SONARR_API_KEY;
	const radarrUrl = env.RADARR_URL;
	const radarrKey = env.RADARR_API_KEY;

	// Fallback/Default values (realistic mock totals)
	const defaultSummary = { moviesCount: 842, showsCount: 148, episodesCount: 12450 };

	// Skip if environment is not set or using placeholders
	if (!sonarrUrl || sonarrUrl.includes('NAS_IP') || !radarrUrl || radarrUrl.includes('NAS_IP')) {
		return json(defaultSummary);
	}

	const now = Date.now();

	// 1. If cache exists and is fully fresh, return it instantly
	if (cache && (now - cache.timestamp < CACHE_TTL)) {
		return json({
			moviesCount: cache.moviesCount,
			showsCount: cache.showsCount,
			episodesCount: cache.episodesCount
		}, {
			headers: { 'X-NASDOOM-Cache': 'HIT-FRESH' }
		});
	}

	// 2. If cache exists but is STALE, return it instantly and refresh in the background
	if (cache) {
		if (!isFetching) {
			isFetching = true;
			// Trigger background update
			fetchLibrarySummaryDirectly(sonarrUrl, sonarrKey, radarrUrl, radarrKey).then((data) => {
				if (data) {
					cache = { ...data, timestamp: Date.now() };
				}
				isFetching = false;
			}).catch(() => {
				isFetching = false;
			});
		}

		return json({
			moviesCount: cache.moviesCount,
			showsCount: cache.showsCount,
			episodesCount: cache.episodesCount
		}, {
			headers: { 'X-NASDOOM-Cache': 'HIT-STALE' }
		});
	}

	// 3. No cache exists yet (cold start). We must fetch synchronously.
	const fetchedData = await fetchLibrarySummaryDirectly(sonarrUrl, sonarrKey, radarrUrl, radarrKey);
	
	if (fetchedData) {
		cache = { ...fetchedData, timestamp: Date.now() };
		return json(fetchedData, {
			headers: { 'X-NASDOOM-Cache': 'MISS' }
		});
	}

	// If fetch failed, return default fallbacks
	return json(defaultSummary, {
		headers: { 'X-NASDOOM-Cache': 'FALLBACK' }
	});
};
