// NASDOOM BFF — notification hub. Receives webhooks straight from the media stack (Radarr, Sonarr,
// Prowlarr, Jellyseerr, Tautulli), curates them (allow-list: imports, health, requests; suppress the
// grab/test/rename/playback firehose), dedups, and forwards to APNs so the app is the single, quiet
// notification surface. Self-gates until WEBHOOK_SECRET + APNs are configured.

import { sendAlertToAll, apnsConfigured } from './apns';

const SECRET = process.env.WEBHOOK_SECRET ?? '';

export const hooksConfigured = (): boolean => !!SECRET;
export const verifyKey = (key: string | null): boolean => !!SECRET && key === SECRET;

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pad = (n: unknown) => String(n ?? 0).padStart(2, '0');

type Category = 'downloads' | 'requests' | 'health';
interface HubEvent {
	category: Category;
	key: string; // dedup identity
	title: string;
	body: string;
	priority: '5' | '10';
	level: 'passive' | 'active' | 'time-sensitive';
	threadId: string;
}

// short-TTL dedup — collapses season-pack floods + the same event arriving from two sources
const seen = new Map<string, number>();
function isDuplicate(key: string, ttlMs = 5 * 60_000): boolean {
	const now = Date.now();
	for (const [k, exp] of seen) if (exp <= now) seen.delete(k);
	if (seen.has(key)) return true;
	seen.set(key, now + ttlMs);
	return false;
}

function epLabel(eps: unknown): { label: string; season: string } {
	if (!Array.isArray(eps) || !eps.length) return { label: '', season: '' };
	const season = str(get(eps[0], 'seasonNumber')) ?? '';
	if (eps.length === 1)
		return {
			label: ` — S${pad(get(eps[0], 'seasonNumber'))}E${pad(get(eps[0], 'episodeNumber'))}`,
			season
		};
	return { label: ` — ${eps.length} episodes`, season };
}

/** Radarr / Sonarr / Prowlarr share the Servarr webhook shape. */
function arrEvent(source: string, b: unknown): HubEvent | null {
	const et = str(get(b, 'eventType'));
	const movie = get(b, 'movie');
	const series = get(b, 'series');
	const name = str(get(movie, 'title')) ?? str(get(series, 'title')) ?? 'Title';
	switch (et) {
		// suppressed noise — the "every little thing"
		case 'Test':
		case 'Grab':
		case 'Rename':
		case 'MovieFileDelete':
		case 'EpisodeFileDelete':
		case 'MovieDelete':
		case 'SeriesDelete':
		case 'ApplicationUpdate':
			return null;
		case 'Download': {
			// Servarr "Download" event == import finished (file landed + imported)
			const isUpgrade = get(b, 'isUpgrade') === true;
			const { label, season } = epLabel(get(b, 'episodes'));
			const key = movie
				? `import:movie:${str(get(movie, 'tmdbId')) ?? name}`
				: `import:series:${str(get(series, 'tvdbId')) ?? name}:${season}`;
			return {
				category: 'downloads',
				key,
				title: isUpgrade ? 'Upgraded' : 'Added to library',
				body: movie ? name : `${name}${label}`,
				priority: '10',
				level: 'active',
				threadId: 'hub.downloads'
			};
		}
		case 'ManualInteractionRequired':
			return {
				category: 'downloads',
				key: `manual:${source}:${name}`,
				title: 'Needs your attention',
				body: `${name} — import needs a manual step`,
				priority: '10',
				level: 'time-sensitive',
				threadId: 'hub.downloads'
			};
		case 'Health':
			return {
				category: 'health',
				key: `health:${source}:${str(get(b, 'message'))}`,
				title: `${cap(source)} issue`,
				body: str(get(b, 'message')) ?? 'Health issue',
				priority: '10',
				level: 'time-sensitive',
				threadId: 'hub.health'
			};
		case 'HealthRestored':
			return {
				category: 'health',
				key: `healthok:${source}:${str(get(b, 'message'))}`,
				title: `${cap(source)} recovered`,
				body: str(get(b, 'message')) ?? 'Health restored',
				priority: '10',
				level: 'active',
				threadId: 'hub.health'
			};
		default:
			return null;
	}
}

/** Jellyseerr webhook — notification_type is the UPPER_SNAKE enum. */
function jellyseerrEvent(b: unknown): HubEvent | null {
	const type = str(get(b, 'notification_type'));
	const subject = str(get(b, 'subject')) ?? 'Request';
	const by =
		str(get(get(b, 'request'), 'requestedBy_username')) ?? str(get(b, 'requestedBy_username'));
	switch (type) {
		case 'MEDIA_PENDING':
			return {
				category: 'requests',
				key: `req-pending:${subject}`,
				title: 'New request',
				body: `${subject}${by ? ` — ${by}` : ''}`,
				priority: '10',
				level: 'active',
				threadId: 'hub.requests'
			};
		case 'MEDIA_AVAILABLE':
			return {
				category: 'requests',
				key: `req-avail:${subject}`,
				title: 'Ready to watch',
				body: subject,
				priority: '10',
				level: 'active',
				threadId: 'hub.requests'
			};
		case 'MEDIA_FAILED':
			return {
				category: 'requests',
				key: `req-fail:${subject}`,
				title: 'Request failed',
				body: subject,
				priority: '10',
				level: 'time-sensitive',
				threadId: 'hub.requests'
			};
		case 'MEDIA_AUTO_APPROVED':
			// a user requested something that auto-approved (e.g. a movie) — the operator still wants
			// to know a request came in, so ping it (audible), just framed as informational.
			return {
				category: 'requests',
				key: `req-auto:${subject}`,
				title: 'New request',
				body: `${subject}${by ? ` — ${by}` : ''} · auto-approved`,
				priority: '10',
				level: 'active',
				threadId: 'hub.requests'
			};
		case 'MEDIA_APPROVED':
			return {
				category: 'requests',
				key: `req-appr:${subject}`,
				title: 'Request approved',
				body: subject,
				priority: '5',
				level: 'passive',
				threadId: 'hub.requests'
			};
		case 'MEDIA_DECLINED':
			return {
				category: 'requests',
				key: `req-decl:${subject}`,
				title: 'Request declined',
				body: subject,
				priority: '5',
				level: 'passive',
				threadId: 'hub.requests'
			};
		default:
			return null; // TEST_NOTIFICATION, issue-*, etc.
	}
}

/** Tautulli — used only for the genuinely useful Plex-health signals (playback stays in-app). */
function tautulliEvent(b: unknown): HubEvent | null {
	const action = str(get(b, 'action')) ?? str(get(b, 'event'));
	const text = str(get(b, 'message')) ?? str(get(b, 'body')) ?? 'Plex';
	switch (action) {
		case 'pmsupdate':
		case 'serverdown':
		case 'plexremoteaccessdown':
			return {
				category: 'health',
				key: `plex:${action}`,
				title: 'Plex',
				body: text,
				priority: '10',
				level: 'time-sensitive',
				threadId: 'hub.health'
			};
		default:
			return null;
	}
}

export async function handleHook(
	source: string,
	body: unknown
): Promise<{ ok: boolean; forwarded: boolean; reason?: string }> {
	if (!apnsConfigured()) return { ok: true, forwarded: false, reason: 'apns_off' };
	let ev: HubEvent | null = null;
	if (source === 'radarr' || source === 'sonarr' || source === 'prowlarr')
		ev = arrEvent(source, body);
	else if (source === 'jellyseerr') ev = jellyseerrEvent(body);
	else if (source === 'tautulli') ev = tautulliEvent(body);
	else return { ok: true, forwarded: false, reason: 'unknown_source' };

	if (!ev) return { ok: true, forwarded: false, reason: 'suppressed' };
	if (isDuplicate(ev.key)) return { ok: true, forwarded: false, reason: 'duplicate' };

	const r = await sendAlertToAll({
		title: ev.title,
		body: ev.body,
		threadId: ev.threadId,
		priority: ev.priority,
		interruptionLevel: ev.level,
		silent: ev.level === 'passive'
	});
	return { ok: true, forwarded: r.sent > 0 };
}
