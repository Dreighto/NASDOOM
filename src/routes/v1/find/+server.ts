// GET /v1/find?q=&scope=music|software|games|books — raw indexer search for non-video content

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { findContent } from '$lib/server/v1/find';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q') ?? '';
	const scope = url.searchParams.get('scope') ?? 'music';
	const res = await findContent(q, scope);
	if (!res.ok && res.reason === 'bad_scope') {
		return jsonError('bad_scope', 'scope must be music|software|games|books', 400);
	}
	return json(res);
};
