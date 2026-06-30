// NASDOOM BFF — HOME aggregation (the front-door dashboard).
//
// One call → hero + the above-the-fold shelves, each as a degradation Section so one dead
// upstream doesn't blank the whole surface (C7). Sources: Plex (recently-added, on-deck),
// Jellyseerr (pending requests), and the live queue (reused from getQueue). Posters are
// returned as /v1/img/plex paths — the app never sees the Plex token (C5).

import { callUpstream } from './upstream';
import { getQueue } from './queue';
import { section, sectionFrom } from './envelope';
import type { Section } from './types';

interface TitleCard {
	ratingKey?: string;
	type: string;
	title: string;
	subtitle?: string;
	year?: number;
	poster?: string;
	progress?: number; // 0..1 (continue-watching)
}

interface HeroCard extends TitleCard {
	summary?: string;
	backdrop?: string;
}

export interface HomeResponse {
	generatedAt: string;
	hero: HeroCard | null;
	sections: Section<unknown>[];
}

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
const n = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const plexImg = (p: unknown): string | undefined => {
	const s = str(p);
	return s ? `/v1/img/plex${s}` : undefined;
};

function plexCard(m: unknown): TitleCard {
	const type = str(get(m, 'type')) ?? 'unknown';
	const isEp = type === 'episode';
	const gp = str(get(m, 'grandparentTitle'));
	const year = n(get(m, 'year'));
	return {
		ratingKey: str(get(m, 'ratingKey')),
		type,
		title: isEp ? (gp ?? str(get(m, 'title')) ?? '') : (str(get(m, 'title')) ?? ''),
		subtitle: isEp
			? `S${str(get(m, 'parentIndex')) ?? '?'}·E${str(get(m, 'index')) ?? '?'} — ${str(get(m, 'title')) ?? ''}`
			: year
				? String(year)
				: undefined,
		year,
		poster: plexImg(get(m, 'thumb'))
	};
}

async function plexMeta(
	path: string,
	query: Record<string, string>
): Promise<{ ok: boolean; items: unknown[] }> {
	const r = await callUpstream('plex', path, { query, accept: 'application/json' });
	if (!r.ok) return { ok: false, items: [] };
	const md = get(get(r.json, 'MediaContainer'), 'Metadata');
	return { ok: true, items: Array.isArray(md) ? md : [] };
}

export async function getHome(): Promise<HomeResponse> {
	const [recent, onDeck, requests, queue] = await Promise.allSettled([
		plexMeta('/library/recentlyAdded', { 'X-Plex-Container-Size': '18' }),
		plexMeta('/library/onDeck', { 'X-Plex-Container-Size': '12' }),
		callUpstream('jellyseerr', '/api/v1/request', {
			query: { filter: 'pending', take: '12', sort: 'added' }
		}),
		getQueue()
	]);

	// ── recently added + hero ──
	const recentOk = recent.status === 'fulfilled' && recent.value.ok;
	const recentItems = recent.status === 'fulfilled' ? recent.value.items : [];
	const recentCards = recentItems.map(plexCard);
	const heroSrc = recentItems.find((m) => str(get(m, 'type')) === 'movie') ?? recentItems[0];
	const hero: HeroCard | null = heroSrc
		? {
				...plexCard(heroSrc),
				summary: str(get(heroSrc, 'summary')),
				backdrop: plexImg(get(heroSrc, 'art'))
			}
		: null;

	// ── continue watching ──
	const onDeckOk = onDeck.status === 'fulfilled' && onDeck.value.ok;
	const onDeckCards: TitleCard[] = (onDeck.status === 'fulfilled' ? onDeck.value.items : []).map(
		(m) => {
			const dur = n(get(m, 'duration'));
			const off = n(get(m, 'viewOffset'));
			return {
				...plexCard(m),
				progress: dur && off != null ? Math.max(0, Math.min(1, off / dur)) : undefined
			};
		}
	);

	// ── pending requests ──
	const reqOk = requests.status === 'fulfilled' && requests.value.ok;
	let reqData: unknown = { count: 0, items: [] };
	if (reqOk && requests.status === 'fulfilled') {
		const j = requests.value.json;
		const results = (get(j, 'results') as unknown[]) ?? [];
		reqData = {
			count: n(get(get(j, 'pageInfo'), 'results')) ?? results.length,
			items: results.map((x) => ({
				id: get(x, 'id'),
				type: str(get(x, 'type')),
				tmdbId: n(get(get(x, 'media'), 'tmdbId')),
				status: get(x, 'status'),
				requestedBy: str(get(get(x, 'requestedBy'), 'displayName'))
			}))
		};
	}

	// ── live activity (queue) ──
	const qOk = queue.status === 'fulfilled';
	const liveSection = qOk
		? section('live-activity', 'ok', {
				downloading: queue.value.global.downloading,
				speedBytesPerSec: queue.value.global.speedBytesPerSec,
				paused: queue.value.global.paused,
				items: queue.value.items
					.slice(0, 5)
					.map((i) => ({ title: i.title, progress: i.progress, status: i.status }))
			})
		: sectionFrom('live-activity', false, null, 'queue failed');

	return {
		generatedAt: new Date().toISOString(),
		hero,
		sections: [
			liveSection,
			sectionFrom('continue-watching', onDeckOk, onDeckCards.slice(0, 12)),
			sectionFrom('pending-requests', reqOk, reqData),
			sectionFrom('recently-added', recentOk, recentCards.slice(0, 18))
		]
	};
}
