// NASDOOM BFF — Plex DASHBOARD (now-playing). Surfaces Tautulli's live activity (who's watching,
// on what, direct-play vs transcode, bandwidth) and a SAFE stream terminate. Tautulli terminate_session
// only stops a STREAM (sends the user a message) — it never touches files, so it's a safe Apply.
// HARD RULE: this module never calls any destructive Plex/Tautulli endpoint (emptyTrash, delete_*).

import { callUpstream } from './upstream';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

export interface NowPlayingSession {
	sessionKey: string;
	user: string;
	title: string; // full title (episode/movie)
	showTitle?: string; // grandparent (series) for TV
	mediaType?: string;
	player?: string; // device + product ("Apple TV · Plex for Apple TV")
	state?: string; // playing | paused | buffering
	progressPercent: number;
	resolution?: string; // "4k", "1080", …
	transcode: 'direct play' | 'copy' | 'transcode' | string;
	isTranscode: boolean;
	transcodeReason?: string;
	bandwidthKbps: number;
	durationMs: number; // total runtime — lets the client tick the progress bar between polls
	viewOffsetMs: number; // current position at fetch time
}

export interface NowPlaying {
	streamCount: number;
	totalBandwidthKbps: number;
	sessions: NowPlayingSession[];
}

function tautulliData(json: unknown): unknown {
	return get(get(json, 'response'), 'data');
}

export async function getNowPlaying(): Promise<NowPlaying> {
	const r = await callUpstream('tautulli', '/api/v2', { query: { cmd: 'get_activity' } });
	const data = tautulliData(r.json);
	const rawSessions = get(data, 'sessions');
	const sessions: NowPlayingSession[] = (Array.isArray(rawSessions) ? rawSessions : []).map((s) => {
		const decision = str(get(s, 'transcode_decision')) ?? 'direct play';
		const player = [str(get(s, 'player')), str(get(s, 'product'))].filter(Boolean).join(' · ');
		return {
			sessionKey: str(get(s, 'session_key')) ?? '',
			user: str(get(s, 'friendly_name')) ?? str(get(s, 'user')) ?? 'Unknown',
			title: str(get(s, 'full_title')) ?? str(get(s, 'title')) ?? '',
			showTitle: str(get(s, 'grandparent_title')) || undefined,
			mediaType: str(get(s, 'media_type')),
			player: player || undefined,
			state: str(get(s, 'state')),
			progressPercent: num(get(s, 'progress_percent')) ?? 0,
			resolution: str(get(s, 'stream_video_resolution')) || undefined,
			transcode: decision,
			isTranscode: decision === 'transcode',
			transcodeReason: str(get(s, 'transcode_video_decision')) || undefined,
			bandwidthKbps: num(get(s, 'bandwidth')) ?? 0,
			durationMs: num(get(s, 'duration')) ?? 0,
			viewOffsetMs: num(get(s, 'view_offset')) ?? 0
		};
	});
	return {
		streamCount: num(get(data, 'stream_count')) ?? sessions.length,
		totalBandwidthKbps: num(get(data, 'total_bandwidth')) ?? 0,
		sessions
	};
}

/** Terminate a stream (safe — stops playback + shows the viewer a message; never touches files). */
export async function terminateSession(
	sessionKey: string,
	message?: string
): Promise<{ ok: boolean; error?: string }> {
	if (!/^[a-zA-Z0-9_-]+$/.test(sessionKey)) return { ok: false, error: 'bad_session_key' };
	const r = await callUpstream('tautulli', '/api/v2', {
		query: {
			cmd: 'terminate_session',
			session_key: sessionKey,
			message: message || 'Stream stopped by the server owner.'
		}
	});
	// Tautulli wraps result in response.result === 'success'
	const result = str(get(get(r.json, 'response'), 'result'));
	return {
		ok: r.ok && result === 'success',
		error: r.ok ? undefined : (r.error ?? 'terminate_failed')
	};
}
