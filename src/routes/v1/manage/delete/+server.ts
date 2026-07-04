// POST /v1/manage/delete  body { kind, fileId } — delete a bad file
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteFile } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ request }) => {
	let body: { kind?: string; fileId?: number };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	if (body.kind !== 'movie' && body.kind !== 'tv')
		return jsonError('bad_kind', 'kind must be movie or tv', 400);
	if (!Number.isInteger(body.fileId))
		return jsonError('bad_fileId', 'fileId must be an integer', 400);
	const res = await deleteFile(body.kind, body.fileId as number);
	return json(res, { status: res.ok ? 200 : 502 });
};
