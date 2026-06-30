// GET /v1/omni/releases?q={title}&kind={movie|tv}&imdb={tt..}&tvdb={n}&key={tmdb:..}
//
// Resolves the `acquirable` boolean for ONE Title by searching Prowlarr and keeping only
// releases that match the Title's known ids. Lazy — called when a Title card is opened,
// not on every keystroke. Degrades (ok:false, degraded:true) if Prowlarr is slow/down.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getReleases } from '$lib/server/v1/releases';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q') ?? '';
	if (!q.trim()) return jsonError('missing_query', 'q is required', 400);
	const kind = url.searchParams.get('kind') === 'tv' ? 'tv' : 'movie';
	const imdb = url.searchParams.get('imdb') ?? undefined;
	const tvdbRaw = url.searchParams.get('tvdb');
	const tvdb = tvdbRaw && Number.isFinite(Number(tvdbRaw)) ? Number(tvdbRaw) : undefined;
	const key = url.searchParams.get('key') ?? undefined;
	try {
		return json(await getReleases({ q, kind, imdb, tvdb, key }));
	} catch (e) {
		return jsonError('releases_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
