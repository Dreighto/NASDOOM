// GET /v1/requests?filter={all|pending|approved|available|processing}&take={n}
//
// The friend-request concierge: who asked for what, enriched with title/poster, plus a
// plain-language state (Needs your approval / On its way / Ready to watch / …) and counts.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getRequests } from '$lib/server/v1/requests';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ url }) => {
	const filter = url.searchParams.get('filter') ?? 'all';
	const takeRaw = url.searchParams.get('take');
	const take = takeRaw && Number.isFinite(Number(takeRaw)) ? Number(takeRaw) : undefined;
	try {
		return json(await getRequests({ filter, take }));
	} catch (e) {
		return jsonError('requests_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
