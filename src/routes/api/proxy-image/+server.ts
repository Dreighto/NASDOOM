import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const targetUrl = url.searchParams.get('url');
	
	if (!targetUrl) {
		return new Response('Missing url parameter', { status: 400 });
	}

	try {
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), 6000); // 5-6 second timeout
		
		const response = await fetch(targetUrl, {
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
				'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
			},
			signal: controller.signal
		});
		
		clearTimeout(timeoutId);

		if (!response.ok) {
			throw new Error(`Failed to fetch image from remote metadata provider: ${response.status} ${response.statusText}`);
		}

		const contentType = response.headers.get('Content-Type') || 'image/jpeg';
		const cacheControl = response.headers.get('Cache-Control') || 'public, max-age=31536000, immutable';

		const headers = new Headers();
		headers.set('Content-Type', contentType);
		headers.set('Cache-Control', cacheControl);

		return new Response(response.body, {
			status: 200,
			headers
		});
	} catch (err: any) {
		console.error(`Image proxy failed for ${targetUrl}:`, err);
		// Return a temporary 307 redirect to a beautiful movie poster themed Unsplash asset
		const fallbackImageUrl = 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&q=80&fit=crop';
		return new Response(null, {
			status: 307,
			headers: { 
				'Location': fallbackImageUrl,
				'X-Proxy-Image-Error': err.message || 'fetch_failed'
			}
		});
	}
};
