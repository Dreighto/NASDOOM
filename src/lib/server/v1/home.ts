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
	/** 'resume' = top of continue-watching; 'featured' = newest recently-added title */
	state?: 'resume' | 'featured';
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
	const ownTitle = str(get(m, 'title')) ?? '';
	const grandparent = str(get(m, 'grandparentTitle')); // episode → show
	const parent = str(get(m, 'parentTitle')); // season → show
	const year = n(get(m, 'year'));

	let title = ownTitle;
	let subtitle: string | undefined = year ? String(year) : undefined;
	if (type === 'episode') {
		title = grandparent ?? ownTitle;
		subtitle = `S${str(get(m, 'parentIndex')) ?? '?'}·E${str(get(m, 'index')) ?? '?'} — ${ownTitle}`;
	} else if (type === 'season') {
		// 'Season 2' is the item's own title — surface the SHOW name instead
		title = parent ?? ownTitle;
		const idx = str(get(m, 'index'));
		subtitle = idx ? `Season ${idx}` : ownTitle;
	}

	return {
		ratingKey: str(get(m, 'ratingKey')),
		type,
		title,
		subtitle,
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

	const recentOk = recent.status === 'fulfilled' && recent.value.ok;
	const recentItems = recent.status === 'fulfilled' ? recent.value.items : [];
	const onDeckItems = onDeck.status === 'fulfilled' ? onDeck.value.items : [];

	// ── recently added ──
	const recentCards = recentItems.map(plexCard);

	// ── continue watching ──
	const onDeckOk = onDeck.status === 'fulfilled' && onDeck.value.ok;
	const resumeProgress = (m: unknown): number | undefined => {
		const dur = n(get(m, 'duration'));
		const off = n(get(m, 'viewOffset'));
		return dur && off != null ? Math.max(0, Math.min(1, off / dur)) : undefined;
	};
	const onDeckCards: TitleCard[] = onDeckItems.map((m) => ({
		...plexCard(m),
		progress: resumeProgress(m)
	}));

	// ── hero: a STATE PICK (spec) — top of continue-watching to resume, else the newest
	// recently-added title to feature (preferring a movie/show for the backdrop, falling back
	// to the very newest item). Never a random poster.
	const isHeroable = (m: unknown) => {
		const t = str(get(m, 'type'));
		return t === 'movie' || t === 'show';
	};
	const heroSrc = onDeckItems[0] ?? recentItems.find(isHeroable) ?? recentItems[0];
	const heroIsResume = onDeckItems.length > 0 && heroSrc === onDeckItems[0];
	const hero: HeroCard | null = heroSrc
		? {
				...plexCard(heroSrc),
				summary: str(get(heroSrc, 'summary')),
				backdrop: plexImg(get(heroSrc, 'art')),
				state: heroIsResume ? 'resume' : 'featured',
				progress: heroIsResume ? resumeProgress(heroSrc) : undefined
			}
		: null;

	// ── pending requests ──
	const reqOk = requests.status === 'fulfilled' && requests.value.ok;
	let reqData: unknown = { count: 0, items: [] };
	if (reqOk && requests.status === 'fulfilled') {
		const j = requests.value.json;
		const raw = get(j, 'results');
		const results = Array.isArray(raw) ? raw : []; // never trust an unexpected 200 shape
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
	// getQueue() reports lane health in lanes[] and does NOT throw when a lane is down, so a
	// fulfilled promise alone isn't "ok": if a lane is unreachable the section is 'degraded'.
	const liveSection =
		queue.status === 'fulfilled'
			? section('live-activity', queue.value.lanes.every((l) => l.ok) ? 'ok' : 'degraded', {
					downloading: queue.value.global.downloading,
					speedBytesPerSec: queue.value.global.speedBytesPerSec,
					paused: queue.value.global.paused,
					lanes: queue.value.lanes,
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
