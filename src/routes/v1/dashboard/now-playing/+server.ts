// GET /v1/dashboard/now-playing — live Plex sessions (via Tautulli): who / what / device / progress /
// direct-play-vs-transcode / bandwidth. Read-only.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getNowPlaying } from '$lib/server/v1/dashboard';

export const GET: RequestHandler = async () => {
	return json(await getNowPlaying());
};
