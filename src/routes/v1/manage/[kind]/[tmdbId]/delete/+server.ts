// POST /v1/manage/{movie|tv}/{tmdbId}/delete  body { deleteFiles, addImportExclusion }
// The ONLY delete path — routes through Radarr/Sonarr (NEVER raw Plex). Two independent toggles:
//   deleteFiles         → remove the media files from disk
//   addImportExclusion  → also stop it from being re-grabbed
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteTitle } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params, request }) => {
	if (params.kind !== 'movie' && params.kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	const tmdbId = Number(params.tmdbId);
	if (!Number.isInteger(tmdbId)) return jsonError('bad_id', 'tmdbId must be an integer', 400);
	let body: { deleteFiles?: boolean; addImportExclusion?: boolean };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	const res = await deleteTitle(
		params.kind,
		tmdbId,
		body.deleteFiles === true,
		body.addImportExclusion === true
	);
	return json(res, { status: res.ok ? 200 : 502 });
};
