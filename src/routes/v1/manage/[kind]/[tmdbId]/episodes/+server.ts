// POST /v1/manage/tv/{tmdbId}/episodes  body { episodeIds:[], monitored?, search? }
//   monitored:boolean → toggle those episodes; search:true → EpisodeSearch (auto-grab)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { setEpisodeMonitored, searchTv } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

export const POST: RequestHandler = async ({ params, request }) => {
	if (params.kind !== 'tv') return jsonError('bad_kind', 'episodes are TV-only', 400);
	const tmdbId = Number(params.tmdbId);
	if (!Number.isInteger(tmdbId)) return jsonError('bad_id', 'tmdbId must be an integer', 400);
	let body: { episodeIds?: unknown; monitored?: boolean; search?: boolean };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	const episodeIds = Array.isArray(body.episodeIds)
		? body.episodeIds.map(Number).filter(Number.isInteger)
		: [];
	if (!episodeIds.length) return jsonError('no_episodes', 'episodeIds (int[]) is required', 400);

	if (typeof body.monitored === 'boolean') {
		const res = await setEpisodeMonitored(episodeIds, body.monitored);
		return json(res, { status: res.ok ? 200 : 502 });
	}
	if (body.search === true) {
		const res = await searchTv(tmdbId, { episodeIds });
		return json(res, { status: res.ok ? 200 : 502 });
	}
	return jsonError('no_action', 'provide monitored (boolean) or search:true', 400);
};
