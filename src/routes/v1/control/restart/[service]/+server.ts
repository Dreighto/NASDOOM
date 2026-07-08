// POST /v1/control/restart/{service} — restart an arr/media service via its system API.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { restartService, type RestartableService } from '$lib/api/restart';
import { jsonError } from '$lib/server/v1/envelope';

const VALID_SERVICES: RestartableService[] = ['sonarr', 'radarr', 'sabnzbd', 'tautulli', 'prowlarr'];

export const POST: RequestHandler = async ({ params }) => {
	const svc = params.service as RestartableService;
	if (!VALID_SERVICES.includes(svc)) {
		return jsonError('invalid_service', `Unknown or non-restartable service: ${svc}`, 400);
	}
	try {
		await restartService(svc);
		return json({ ok: true, service: svc });
	} catch (e) {
		return jsonError('restart_failed', e instanceof Error ? e.message : String(e), 502);
	}
};
