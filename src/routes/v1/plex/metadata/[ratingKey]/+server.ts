// GET /v1/plex/metadata/{ratingKey} — Versions & Files (resolution/HDR/codecs/audio/subs/size).
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPlexMetadata } from '$lib/server/v1/plexMedia';
import { jsonError } from '$lib/server/v1/envelope';

export const GET: RequestHandler = async ({ params }) => {
	const detail = await getPlexMetadata(params.ratingKey);
	if (!detail) return jsonError('not_found', 'no Plex item for that ratingKey', 404);
	return json(detail);
};
