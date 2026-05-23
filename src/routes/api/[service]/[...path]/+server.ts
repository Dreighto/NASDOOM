import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as env from '$env/static/private';

// Helper to determine if we should force mock mode (e.g. for development or if env isn't fully configured)
const FORCE_MOCKS = false;

// ── Service Port & URL Resolution ──────────────────────────────────────────
function getServiceConfig(service: string) {
	const uppercase = service.toUpperCase();
	const envMap = env as unknown as Record<string, string>;
	const baseUrl = envMap[`${uppercase}_URL`] || '';
	const apiKey = envMap[`${uppercase}_API_KEY`] || envMap[`${uppercase}_TOKEN`] || '';
	return { baseUrl, apiKey };
}

// ── Structured Mock Data Generator ──────────────────────────────────────────
function getMockData(service: string, urlPath: string, searchParams: URLSearchParams, method: string) {
	const serviceName = service.toLowerCase();
	
	// ── SONARR MOCKS ──
	if (serviceName === 'sonarr') {
		if (urlPath.includes('v3/series/lookup')) {
			const term = searchParams.get('term')?.toLowerCase() || '';
			const allLookup = [
				{ id: 101, title: 'Severance', year: 2022, status: 'continuing', images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400' }], seasons: [1, 2] },
				{ id: 102, title: 'Silo', year: 2023, status: 'continuing', images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?w=400' }], seasons: [1, 2] },
				{ id: 103, title: 'The Last of Us', year: 2023, status: 'continuing', images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=400' }], seasons: [1, 2] },
				{ id: 104, title: 'Succession', year: 2018, status: 'ended', images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400' }], seasons: [1, 2, 3, 4] }
			];
			return allLookup.filter(item => item.title.toLowerCase().includes(term));
		}
		
		if (urlPath.includes('v3/series')) {
			// Check if we are asking for a single series or all series
			const idMatch = urlPath.match(/series\/(\d+)/);
			if (idMatch) {
				const id = parseInt(idMatch[1]);
				return {
					id,
					title: id === 1 ? 'Severance' : id === 2 ? 'Silo' : 'The Last of Us',
					year: 2022,
					status: 'continuing',
					monitored: true,
					qualityProfileId: 1,
					path: `/media/TV/${id === 1 ? 'Severance' : id === 2 ? 'Silo' : 'The Last of Us'}`,
					statistics: { seasonCount: 1, episodeFileCount: 9, episodeCount: 9, sizeOnDisk: 18427000000 },
					images: [{ coverType: 'poster', url: id === 1 ? 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400' : 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?w=400' }]
				};
			}
			return [
				{ id: 1, title: 'Severance', year: 2022, status: 'continuing', monitored: true, images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400' }], statistics: { seasonCount: 1, episodeFileCount: 9, episodeCount: 9, sizeOnDisk: 18427000000 } },
				{ id: 2, title: 'Silo', year: 2023, status: 'continuing', monitored: true, images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?w=400' }], statistics: { seasonCount: 1, episodeFileCount: 10, episodeCount: 10, sizeOnDisk: 21543000000 } },
				{ id: 3, title: 'The Last of Us', year: 2023, status: 'continuing', monitored: false, images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=400' }], statistics: { seasonCount: 1, episodeFileCount: 9, episodeCount: 9, sizeOnDisk: 24521000000 } }
			];
		}
		
		if (urlPath.includes('v3/episode')) {
			const seriesId = searchParams.get('seriesId');
			return [
				{ id: 1001, seriesId: Number(seriesId), seasonNumber: 1, episodeNumber: 1, title: 'Good News About Hell', airDate: '2022-02-18', hasFile: true, monitored: true },
				{ id: 1002, seriesId: Number(seriesId), seasonNumber: 1, episodeNumber: 2, title: 'Half Loop', airDate: '2022-02-18', hasFile: true, monitored: true },
				{ id: 1003, seriesId: Number(seriesId), seasonNumber: 1, episodeNumber: 3, title: 'In Perpetuity', airDate: '2022-02-25', hasFile: false, monitored: true },
				{ id: 1004, seriesId: Number(seriesId), seasonNumber: 1, episodeNumber: 4, title: 'The You You Are', airDate: '2022-03-04', hasFile: false, monitored: false }
			];
		}
		
		if (urlPath.includes('v3/qualityprofile')) {
			return [
				{ id: 1, name: 'HD - 1080p' },
				{ id: 2, name: 'Ultra-HD - 4K' },
				{ id: 3, name: 'Any / Raw' }
			];
		}
		
		if (urlPath.includes('v3/queue')) {
			return {
				records: [
					{ id: 501, title: 'Severance - S01E03 [WEBDL-1080p]', size: 2147483648, sizeleft: 1073741824, status: 'downloading', timeleft: '00:08:24' }
				]
			};
		}
	}
	
	// ── RADARR MOCKS ──
	if (serviceName === 'radarr') {
		if (urlPath.includes('v3/movie/lookup')) {
			const term = searchParams.get('term')?.toLowerCase() || '';
			const allLookup = [
				{ id: 201, title: 'Dune: Part Two', year: 2024, status: 'released', images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=400' }] },
				{ id: 202, title: 'Blade Runner 2049', year: 2017, status: 'released', images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=400' }] },
				{ id: 203, title: 'Interstellar', year: 2014, status: 'released', images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400' }] }
			];
			return allLookup.filter(item => item.title.toLowerCase().includes(term));
		}
		
		if (urlPath.includes('v3/movie')) {
			const idMatch = urlPath.match(/movie\/(\d+)/);
			if (idMatch) {
				const id = parseInt(idMatch[1]);
				return {
					id,
					title: id === 11 ? 'Dune: Part Two' : id === 12 ? 'Blade Runner 2049' : 'Interstellar',
					year: 2024,
					monitored: true,
					hasFile: true,
					sizeOnDisk: 15421000000,
					qualityProfileId: 1,
					images: [{ coverType: 'poster', url: id === 11 ? 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=400' : 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=400' }]
				};
			}
			return [
				{ id: 11, title: 'Dune: Part Two', year: 2024, monitored: true, hasFile: true, sizeOnDisk: 15421000000, images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=400' }] },
				{ id: 12, title: 'Blade Runner 2049', year: 2017, monitored: true, hasFile: false, sizeOnDisk: 0, images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=400' }] },
				{ id: 13, title: 'Interstellar', year: 2014, monitored: false, hasFile: true, sizeOnDisk: 12480000000, images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400' }] }
			];
		}
		
		if (urlPath.includes('v3/qualityprofile')) {
			return [
				{ id: 1, name: 'HD - 1080p' },
				{ id: 2, name: 'Ultra-HD - 4K' },
				{ id: 3, name: 'Any / Raw' }
			];
		}
		
		if (urlPath.includes('v3/queue')) {
			return {
				records: [
					{ id: 601, title: 'Blade Runner 2049 (2017) [UHD-4K]', size: 45200000000, sizeleft: 32400000000, status: 'downloading', timeleft: '01:12:00' }
				]
			};
		}
	}
	
	// ── SABNZBD MOCKS ──
	if (serviceName === 'sabnzbd') {
		const mode = searchParams.get('mode');
		if (mode === 'queue') {
			return {
				queue: {
					status: 'Downloading',
					speed: '48.2', // MB/s
					timeleft: '0:14:12',
					size: '32.1 GB',
					sizeleft: '12.4 GB',
					paused: false,
					diskspace1: '1420.5', // Free GB
					diskspace2: '4000.0', // Total GB
					slots: [
						{ nzo_id: 'sab_1', filename: 'Severance.S01.1080p.HEVC', size: '18.4 GB', sizeleft: '4.2 GB', percentage: '77', status: 'Downloading', timeleft: '0:03:45' },
						{ nzo_id: 'sab_2', filename: 'Dune.Part.Two.2160p.DoVi.HDR', size: '45.1 GB', sizeleft: '45.1 GB', percentage: '0', status: 'Paused', timeleft: '0:00:00' }
					]
				}
			};
		}
		if (mode === 'history') {
			return {
				history: {
					slots: [
						{ nzo_id: 'sab_hist_1', name: 'Silo.S01E10.1080p.WEB', completed: 1779500000, size: '2.4 GB', status: 'Completed', storage: '/media/Downloads/completed' },
						{ nzo_id: 'sab_hist_2', name: 'The.Last.of.Us.S01.1080p', completed: 1779400000, size: '24.1 GB', status: 'Completed', storage: '/media/Downloads/completed' }
					]
				}
			};
		}
		return { status: true };
	}
	
	// ── NZBGET MOCKS ──
	if (serviceName === 'nzbget') {
		// NZBGet uses JSON-RPC
		return { result: [] };
	}
	
	// ── PLEX MOCKS ──
	if (serviceName === 'plex') {
		if (urlPath.includes('library/sections')) {
			return {
				MediaContainer: {
					Directory: [
						{ key: '1', type: 'movie', title: 'Movies' },
						{ key: '2', type: 'show', title: 'TV Shows' }
					]
				}
			};
		}
		if (urlPath.includes('status/sessions')) {
			return {
				MediaContainer: {
					size: 1,
					Metadata: [
						{ sessionKey: 'plex_s_1', title: 'Good News About Hell', type: 'episode', grandparentTitle: 'Severance', user: { title: 'dreighto' }, Player: { state: 'playing' } }
					]
				}
			};
		}
	}
	
	// ── TAUTULLI MOCKS ──
	if (serviceName === 'tautulli') {
		const cmd = searchParams.get('cmd');
		if (cmd === 'get_activity') {
			return {
				response: {
					data: {
						stream_count: '1',
						sessions: [
							{ session_key: 't_s_1', title: 'Good News About Hell', type: 'episode', grandparent_title: 'Severance', user: 'dreighto', state: 'playing', progress_percent: 42, product: 'Plex for iOS', quality: '1080p Direct Play' }
						]
					}
				}
			};
		}
		if (cmd === 'get_home_stats') {
			return {
				response: {
					data: [
						{ stat_id: 'top_movies', stat_name: 'Top Movies', rows: [{ title: 'Dune: Part Two', play_count: 5 }] },
						{ stat_id: 'top_shows', stat_name: 'Top TV Shows', rows: [{ title: 'Severance', play_count: 14 }] },
						{ stat_id: 'top_users', stat_name: 'Top Users', rows: [{ user: 'dreighto', play_count: 52 }] }
					]
				}
			};
		}
		if (cmd === 'get_plays_by_date') {
			const plays: Record<string, number> = {};
			const now = new Date();
			for (let i = 29; i >= 0; i--) {
				const d = new Date(now);
				d.setDate(now.getDate() - i);
				const dateString = d.toISOString().split('T')[0];
				plays[dateString] = Math.floor(Math.random() * 15) + 2; // 2-17 plays per day
			}
			return {
				response: {
					data: {
						categories: Object.keys(plays),
						series: [{ name: 'Plays', data: Object.values(plays) }]
					}
				}
			};
		}
		if (cmd === 'get_users_table') {
			return {
				response: {
					data: {
						data: [
							{ user_id: 'u1', username: 'dreighto', play_count: 120, last_seen: 1779500000, is_active: true },
							{ user_id: 'u2', username: 'couch_potato', play_count: 5, last_seen: 1775000000, is_active: false }, // inactive
							{ user_id: 'u3', username: 'guest_user', play_count: 0, last_seen: 0, is_active: false } // never seen
						]
					}
				}
			};
		}
	}
	
	// Default mock response
	return { mock: true, service, path: urlPath, method };
}

// ── Generic Catch-All Handler ──────────────────────────────────────────────
const handleProxy: RequestHandler = async ({ params, url, request }) => {
	const service = params.service;
	const urlPath = params.path;
	
	if (!service) {
		return json({ error: 'Missing service parameter' }, { status: 400 });
	}
	
	const { baseUrl, apiKey } = getServiceConfig(service);
	
	// If credentials or base url are missing, or we're forcing mocks, fall back to mock data
	if (FORCE_MOCKS || !baseUrl || baseUrl.includes('NAS_IP') || baseUrl.includes('TBD')) {
		const mockResponse = getMockData(service, urlPath || '', url.searchParams, request.method);
		// Append a _mocked header indicator so the UI can flag that it's running on mock data
		return json(mockResponse, {
			headers: { 'X-NASDOOM-Mocked': 'true' }
		});
	}
	
	// Construct the actual destination URL
	const queryParams = new URLSearchParams(url.searchParams);
	let targetUrl = `${baseUrl}/${urlPath}`;
	
	// Service-specific API key injection
	const headers = new Headers();
	const reqMethod = request.method;
	let reqBody: any = null;
	
	if (reqMethod !== 'GET' && reqMethod !== 'HEAD') {
		reqBody = await request.text();
		headers.set('Content-Type', request.headers.get('Content-Type') || 'application/json');
	}
	
	const serviceName = service.toLowerCase();
	if (serviceName === 'sonarr' || serviceName === 'radarr') {
		headers.set('X-Api-Key', apiKey);
	} else if (serviceName === 'sabnzbd') {
		queryParams.set('apikey', apiKey);
		queryParams.set('output', 'json');
	} else if (serviceName === 'tautulli') {
		queryParams.set('apikey', apiKey);
	} else if (serviceName === 'plex') {
		headers.set('X-Plex-Token', apiKey);
		headers.set('Accept', 'application/json');
	} else if (serviceName === 'nzbget') {
		// NZBGet basic auth injection
		const user = env.NZBGET_USER || 'nzbget';
		const pass = env.NZBGET_PASS || '';
		headers.set('Authorization', 'Basic ' + btoa(`${user}:${pass}`));
	}
	
	const finalUrl = queryParams.toString() ? `${targetUrl}?${queryParams.toString()}` : targetUrl;
	
	try {
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), 4000); // 4-second fail-closed timeout
		
		const response = await fetch(finalUrl, {
			method: reqMethod,
			headers,
			body: reqBody,
			signal: controller.signal
		});
		
		clearTimeout(timeoutId);
		
		if (!response.ok) {
			// If we get an error from the live service, return the structured mock data as fallback
			const mockResponse = getMockData(service, urlPath || '', url.searchParams, reqMethod);
			return json(mockResponse, {
				headers: { 'X-NASDOOM-Mocked': 'true', 'X-NASDOOM-Live-Error': `${response.status}` }
			});
		}
		
		const data = await response.json();
		return json(data);
	} catch (err: any) {
		// On connection refused, timeout, or any other fetch exception, return elegant mock data
		const mockResponse = getMockData(service, urlPath || '', url.searchParams, reqMethod);
		return json(mockResponse, {
			headers: { 'X-NASDOOM-Mocked': 'true', 'X-NASDOOM-Live-Error': err.message || 'fetch_failed' }
		});
	}
};

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const DELETE = handleProxy;
