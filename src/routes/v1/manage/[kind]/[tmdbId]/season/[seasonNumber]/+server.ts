// GET  /v1/manage/tv/{tmdbId}/season/{seasonNumber}          — episodes in the season
// POST /v1/manage/tv/{tmdbId}/season/{seasonNumber}  body { monitored?, search? }
//        monitored:boolean → toggle the whole season; search:true → SeasonSearch (auto-grab)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEpisodes, setSeasonMonitored, searchTv } from '$lib/server/v1/manage';
import { jsonError } from '$lib/server/v1/envelope';

function parse(params: { kind: string; tmdbId: string; seasonNumber: string }) {
	if (params.kind !== 'tv') return { err: jsonError('bad_kind', 'seasons are TV-only', 400) };
	const tmdbId = Number(params.tmdbId);
	const seasonNumber = Number(params.seasonNumber);
	if (!Number.isInteger(tmdbId) || !Number.isInteger(seasonNumber))
		return { err: jsonError('bad_id', 'tmdbId and seasonNumber must be integers', 400) };
	return { tmdbId, seasonNumber };
}

export const GET: RequestHandler = async ({ params }) => {
	const p = parse(params as never);
	if (p.err) return p.err;
	const episodes = await getEpisodes(p.tmdbId, p.seasonNumber);
	if (episodes === null) return jsonError('not_managed', 'series not in library', 404);
	return json({ episodes });
};

export const POST: RequestHandler = async ({ params, request }) => {
	const p = parse(params as never);
	if (p.err) return p.err;
	let body: { monitored?: boolean; search?: boolean };
	try {
		body = await request.json();
	} catch {
		return jsonError('bad_body', 'invalid JSON', 400);
	}
	if (typeof body.monitored === 'boolean') {
		const res = await setSeasonMonitored(p.tmdbId, p.seasonNumber, body.monitored);
		return json(res, { status: res.ok ? 200 : 502 });
	}
	if (body.search === true) {
		const res = await searchTv(p.tmdbId, { seasonNumber: p.seasonNumber });
		return json(res, { status: res.ok ? 200 : 502 });
	}
	return jsonError('no_action', 'provide monitored (boolean) or search:true', 400);
};
