// GET /v1/home — the front-door dashboard in one call.
// Hero + above-the-fold shelves (live activity, continue-watching, pending requests,
// recently-added), each a degradation Section so one dead upstream never blanks the surface.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getHome } from '$lib/server/v1/home';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async () => {
	try {
		return json(await getHome());
	} catch (e) {
		return jsonError('home_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
