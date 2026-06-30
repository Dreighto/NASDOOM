// GET /v1/omni?q={query} — the marquee cross-source search.
// Returns unified Titles (one per canonical tmdb key) merged across Jellyseerr (spine),
// Radarr + Sonarr (managed overlay), each with presence{inLibrary,managed,acquirable} +
// badge. The client filters this one set into the Library/Films/TV lenses.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOmni } from '$lib/server/v1/omni';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q') ?? '';
	try {
		return json(await getOmni(q));
	} catch (e) {
		return jsonError('omni_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
