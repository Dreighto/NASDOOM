import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';

// Helper to determine if we should force mock mode (e.g. for development or if env isn't fully configured)
const FORCE_MOCKS = false;

// In-memory response cache for heavy catalog endpoints
interface ProxyCacheEntry {
	data: any;
	timestamp: number;
}

const proxyCache = new Map<string, ProxyCacheEntry>();
const proxyFetchInProgress = new Set<string>(); // Prevent duplicate concurrent background fetches
const PROXY_CACHE_TTL = 5 * 60 * 1000; // 5 minutes cache TTL

// Recursive URL rewriter to redirect relative and absolute images back through our reverse proxy
function rewriteUrls(obj: any, service: string): any {
	if (obj === null || obj === undefined) return obj;
	
	if (typeof obj === 'string') {
		// 1. Check if it is a relative MediaCover or MediaCoverProxy URL (case-insensitive)
		const lowerObj = obj.toLowerCase();
		
		if (lowerObj.includes('/mediacoverproxy/')) {
			const index = lowerObj.indexOf('/mediacoverproxy/');
			const actualPath = obj.substring(index); // keeps original casing, e.g. "/MediaCoverProxy/..."
			const cleanPath = actualPath.startsWith('/') ? actualPath.substring(1) : actualPath;
			return `/api/${service}/${cleanPath}`;
		}
		
		if (lowerObj.includes('/mediacover/')) {
			const index = lowerObj.indexOf('/mediacover/');
			const actualPath = obj.substring(index); // keeps original casing, e.g. "/MediaCover/..."
			const cleanPath = actualPath.startsWith('/') ? actualPath.substring(1) : actualPath;
			return `/api/${service}/${cleanPath}`;
		}

		if (
			obj.startsWith('MediaCover/') || 
			obj.startsWith('mediacover/') || 
			obj.startsWith('MediaCoverProxy/') || 
			obj.startsWith('mediacoverproxy/')
		) {
			return `/api/${service}/${obj}`;
		}
		
		// 2. Check if it is an absolute remote URL from metadata providers (TVDB, TMDB, fanart.tv)
		if (obj.startsWith('http://') || obj.startsWith('https://')) {
			// Skip if it is already an unsplash image or our own api proxy-image URL
			if (obj.includes('unsplash.com') || obj.includes('/api/proxy-image')) {
				return obj;
			}
			// Route common artwork domains and images through our server-side image proxy
			if (
				obj.includes('thetvdb.com') || 
				obj.includes('tmdb.org') || 
				obj.includes('fanart.tv') ||
				obj.endsWith('.jpg') || 
				obj.endsWith('.jpeg') || 
				obj.endsWith('.png') ||
				obj.includes('cover') ||
				obj.includes('poster')
			) {
				return `/api/proxy-image?url=${encodeURIComponent(obj)}`;
			}
		}
		return obj;
	}
	
	if (Array.isArray(obj)) {
		return obj.map(item => rewriteUrls(item, service));
	}
	
	if (typeof obj === 'object') {
		const newObj: any = {};
		for (const key of Object.keys(obj)) {
			newObj[key] = rewriteUrls(obj[key], service);
		}
		return newObj;
	}
	
	return obj;
}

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
			const filtered = allLookup.filter(item => item.title.toLowerCase().includes(term));
			if (filtered.length > 0) return filtered;
			
			if (term.trim()) {
				const capitalizedTerm = term.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
				return [
					{ 
						id: Math.floor(Math.random() * 1000) + 1000, 
						title: capitalizedTerm, 
						year: new Date().getFullYear(), 
						status: 'continuing', 
						images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400' }], 
						seasons: [1] 
					}
				];
			}
			return [];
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
			const filtered = allLookup.filter(item => item.title.toLowerCase().includes(term));
			if (filtered.length > 0) return filtered;
			
			if (term.trim()) {
				const capitalizedTerm = term.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
				return [
					{ 
						id: Math.floor(Math.random() * 1000) + 2000, 
						title: capitalizedTerm, 
						year: new Date().getFullYear(), 
						status: 'released', 
						images: [{ coverType: 'poster', url: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=400' }] 
					}
				];
			}
			return [];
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
	
	const serviceName = service.toLowerCase();
	const { baseUrl, apiKey } = getServiceConfig(service);
	
	const reqMethod = request.method;
	const isCacheable = reqMethod === 'GET' && (
		(serviceName === 'radarr' && urlPath === 'v3/movie') ||
		(serviceName === 'sonarr' && urlPath === 'v3/series')
	);
	const cacheKey = `${serviceName}:${urlPath}`;

	if (isCacheable) {
		const now = Date.now();
		const cached = proxyCache.get(cacheKey);

		if (cached && (now - cached.timestamp < PROXY_CACHE_TTL)) {
			// Fresh cache hit
			return json(cached.data, {
				headers: {
					'X-NASDOOM-Proxy': 'true',
					'X-NASDOOM-Cache': 'HIT-FRESH'
				}
			});
		}

		if (cached) {
			// Stale cache hit, return immediately and refresh in background
			if (!proxyFetchInProgress.has(cacheKey)) {
				proxyFetchInProgress.add(cacheKey);
				
				// Re-construct background destination URL
				const queryParams = new URLSearchParams(url.searchParams);
				let targetUrl = '';
				if (urlPath.startsWith('v3/')) {
					targetUrl = `${baseUrl}/api/${urlPath}`;
				} else {
					targetUrl = `${baseUrl}/${urlPath}`;
				}
				const bgUrl = queryParams.toString() ? `${targetUrl}?${queryParams.toString()}` : targetUrl;

				(async () => {
					try {
						const bgHeaders = new Headers();
						bgHeaders.set('X-Api-Key', apiKey);
						
						const controller = new AbortController();
						const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s background update limit
						
						const bgResponse = await fetch(bgUrl, {
							method: 'GET',
							headers: bgHeaders,
							signal: controller.signal
						});
						
						clearTimeout(timeoutId);
						
						if (bgResponse.ok) {
							const rawData = await bgResponse.json();
							const modifiedData = rewriteUrls(rawData, serviceName);
							proxyCache.set(cacheKey, {
								data: modifiedData,
								timestamp: Date.now()
							});
							console.log(`[Cache] Background refresh succeeded for ${cacheKey}`);
						} else {
							console.error(`[Cache] Background refresh failed for ${cacheKey}: ${bgResponse.status}`);
						}
					} catch (e: any) {
						console.error(`[Cache] Background refresh exception for ${cacheKey}:`, e.message || e);
					} finally {
						proxyFetchInProgress.delete(cacheKey);
					}
				})();
			}

			return json(cached.data, {
				headers: {
					'X-NASDOOM-Proxy': 'true',
					'X-NASDOOM-Cache': 'HIT-STALE'
				}
			});
		}
	}

	// If credentials or base url are missing, or we're forcing mocks, fall back to mock data
	if (FORCE_MOCKS || !baseUrl || baseUrl.includes('NAS_IP') || baseUrl.includes('TBD')) {
		// If the request is for an image cover, return an elegant redirect fallback instead of JSON
		const pathLower = urlPath ? urlPath.toLowerCase() : '';
		if (pathLower && (pathLower.includes('mediacover') || pathLower.includes('cover') || pathLower.endsWith('.jpg') || pathLower.endsWith('.jpeg') || pathLower.endsWith('.png'))) {
			let fallbackImageUrl = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&q=80&fit=crop';
			if (serviceName === 'sonarr') {
				fallbackImageUrl = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&q=80&fit=crop';
			} else if (serviceName === 'radarr') {
				fallbackImageUrl = 'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=400&q=80&fit=crop';
			}
			return new Response(null, {
				status: 307,
				headers: { 'Location': fallbackImageUrl }
			});
		}

		const mockResponse = getMockData(service, urlPath || '', url.searchParams, request.method);
		// Append a _mocked header indicator so the UI can flag that it's running on mock data
		return json(mockResponse, {
			headers: { 'X-NASDOOM-Mocked': 'true' }
		});
	}
	
	// Construct the actual destination URL
	const queryParams = new URLSearchParams(url.searchParams);
	
	let targetUrl = '';
	if ((serviceName === 'sonarr' || serviceName === 'radarr') && urlPath) {
		const mediaCoverMatch = urlPath.match(/MediaCover(?:Proxy)?\/(.*)/i);
		if (mediaCoverMatch) {
			targetUrl = `${baseUrl}/api/v3/mediacover/${mediaCoverMatch[1]}`;
		} else if (urlPath.startsWith('v3/')) {
			targetUrl = `${baseUrl}/api/${urlPath}`;
		} else {
			targetUrl = `${baseUrl}/${urlPath}`;
		}
	} else if (serviceName === 'sabnzbd' && !urlPath) {
		targetUrl = `${baseUrl}/api`;
	} else {
		targetUrl = `${baseUrl}/${urlPath}`;
	}
	
	// Service-specific API key injection
	const headers = new Headers();
	let reqBody: any = null;
	
	if (reqMethod !== 'GET' && reqMethod !== 'HEAD') {
		reqBody = await request.text();
		headers.set('Content-Type', request.headers.get('Content-Type') || 'application/json');
	}
	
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
		const timeoutId = setTimeout(() => controller.abort(), 30000); // 30-second timeout for large libraries over Tailscale
		
		const response = await fetch(finalUrl, {
			method: reqMethod,
			headers,
			body: reqBody,
			signal: controller.signal
		});
		
		clearTimeout(timeoutId);
		
		if (!response.ok) {
			// If the request was for an image cover, return an elegant redirect fallback instead of JSON
			const pathLower = urlPath ? urlPath.toLowerCase() : '';
			if (pathLower && (pathLower.includes('mediacover') || pathLower.includes('cover') || pathLower.endsWith('.jpg') || pathLower.endsWith('.jpeg') || pathLower.endsWith('.png'))) {
				let fallbackImageUrl = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&q=80&fit=crop';
				if (serviceName === 'sonarr') {
					fallbackImageUrl = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&q=80&fit=crop';
				} else if (serviceName === 'radarr') {
					fallbackImageUrl = 'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=400&q=80&fit=crop';
				}
				return new Response(null, {
					status: 307,
					headers: { 'Location': fallbackImageUrl }
				});
			}

			// If we get an error from the live service, return the structured mock data as fallback
			const mockResponse = getMockData(service, urlPath || '', url.searchParams, reqMethod);
			return json(mockResponse, {
				headers: { 'X-NASDOOM-Mocked': 'true', 'X-NASDOOM-Live-Error': `${response.status}` }
			});
		}
		
		const contentType = response.headers.get('Content-Type') || '';
		if (contentType.includes('application/json') || contentType.includes('text/json')) {
			const data = await response.json();
			const modifiedData = rewriteUrls(data, serviceName);
			
			if (isCacheable) {
				proxyCache.set(cacheKey, {
					data: modifiedData,
					timestamp: Date.now()
				});
			}

			return json(modifiedData, {
				headers: {
					'X-NASDOOM-Proxy': 'true',
					'X-NASDOOM-Cache': 'MISS'
				}
			});
		} else {
			// Stream raw binary back (images, media, etc.)
			const headers = new Headers();
			headers.set('Content-Type', contentType || 'application/octet-stream');
			
			const cacheControl = response.headers.get('Cache-Control');
			if (cacheControl) {
				headers.set('Cache-Control', cacheControl);
			} else {
				headers.set('Cache-Control', 'public, max-age=31536000, immutable');
			}
			
			return new Response(response.body, {
				status: response.status,
				headers
			});
		}
	} catch (err: any) {
		// On connection refused, timeout, or any other fetch exception:
		// If requesting an image, redirect to beautiful fallback poster
		const pathLower = urlPath ? urlPath.toLowerCase() : '';
		if (pathLower && (pathLower.includes('mediacover') || pathLower.includes('cover') || pathLower.endsWith('.jpg') || pathLower.endsWith('.jpeg') || pathLower.endsWith('.png'))) {
			let fallbackImageUrl = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&q=80&fit=crop';
			if (serviceName === 'sonarr') {
				fallbackImageUrl = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&q=80&fit=crop';
			} else if (serviceName === 'radarr') {
				fallbackImageUrl = 'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=400&q=80&fit=crop';
			}
			return new Response(null, {
				status: 307,
				headers: { 'Location': fallbackImageUrl, 'X-NASDOOM-Live-Error': err.message || 'fetch_failed' }
			});
		}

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
