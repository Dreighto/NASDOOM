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

/** The detail target for tapping a card — a movie/show tmdb id (episodes/seasons resolve to their show). */
interface DetailTarget {
	kind: 'movie' | 'tv';
	tmdbId: number;
}

interface TitleCard {
	ratingKey?: string;
	type: string;
	title: string;
	subtitle?: string;
	year?: number;
	poster?: string;
	progress?: number; // 0..1 (continue-watching)
	detail?: DetailTarget; // present → poster is tappable into the detail view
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

/** pull the tmdb id out of a Plex item's external Guid array (needs includeGuids=1). */
function tmdbFromGuids(item: unknown): number | undefined {
	const guids = get(item, 'Guid');
	if (!Array.isArray(guids)) return undefined;
	for (const g of guids) {
		const id = str(get(g, 'id'));
		if (id?.startsWith('tmdb://')) return n(id.slice(7));
	}
	return undefined;
}

/** for a season/episode, the ratingKey of its parent SHOW (whose tmdb id the detail keys on). */
function showRatingKey(item: unknown): string | undefined {
	const type = str(get(item, 'type'));
	if (type === 'episode') return str(get(item, 'grandparentRatingKey'));
	if (type === 'season') return str(get(item, 'parentRatingKey'));
	return undefined;
}

/** resolve a show's tmdb id from its ratingKey (one fetch, cached by the caller). */
async function resolveShowTmdb(ratingKey: string): Promise<number | undefined> {
	const r = await callUpstream('plex', `/library/metadata/${ratingKey}`, {
		query: { includeGuids: '1' },
		accept: 'application/json'
	});
	if (!r.ok) return undefined;
	const md = get(get(r.json, 'MediaContainer'), 'Metadata');
	return tmdbFromGuids(Array.isArray(md) ? md[0] : undefined);
}

export async function getHome(): Promise<HomeResponse> {
	const [recent, onDeck, requests, queue] = await Promise.allSettled([
		// fetch extra so the shelf stays full after per-show dedup (many episodes → one card)
		plexMeta('/library/recentlyAdded', { 'X-Plex-Container-Size': '50', includeGuids: '1' }),
		plexMeta('/library/onDeck', { 'X-Plex-Container-Size': '12', includeGuids: '1' }),
		callUpstream('jellyseerr', '/api/v1/request', {
			query: { filter: 'pending', take: '12', sort: 'added' }
		}),
		getQueue()
	]);

	const recentOk = recent.status === 'fulfilled' && recent.value.ok;
	const recentRaw = recent.status === 'fulfilled' ? recent.value.items : [];
	// one card per show: collapse multiple recently-added episodes/seasons of the same show
	// (movies stay unique). recentlyAdded is newest-first, so the first kept is the most recent.
	const seenShow = new Set<string>();
	const recentItems = recentRaw
		.filter((m) => {
			const key = showRatingKey(m) ?? str(get(m, 'ratingKey'));
			if (!key || seenShow.has(key)) return false;
			seenShow.add(key);
			return true;
		})
		.slice(0, 18); // cap the shelf after dedup
	const onDeckItems = onDeck.status === 'fulfilled' ? onDeck.value.items : [];

	// ── detail targets: resolve each card to (kind, tmdbId). movies/shows carry their own tmdb
	// guid inline; episodes/seasons resolve to their parent SHOW (one fetch per unique show). ──
	const showRKs = new Set<string>();
	for (const m of [...recentItems, ...onDeckItems]) {
		const srk = showRatingKey(m);
		if (srk) showRKs.add(srk);
	}
	const showTmdb = new Map<string, number>();
	await Promise.all(
		[...showRKs].map(async (rk) => {
			const t = await resolveShowTmdb(rk);
			if (t) showTmdb.set(rk, t);
		})
	);
	const detailOf = (m: unknown): DetailTarget | undefined => {
		const type = str(get(m, 'type'));
		if (type === 'movie') {
			const t = tmdbFromGuids(m);
			return t ? { kind: 'movie', tmdbId: t } : undefined;
		}
		if (type === 'show') {
			const t = tmdbFromGuids(m);
			return t ? { kind: 'tv', tmdbId: t } : undefined;
		}
		const srk = showRatingKey(m);
		const t = srk ? showTmdb.get(srk) : undefined;
		return t ? { kind: 'tv', tmdbId: t } : undefined;
	};

	// ── clean TMDB posters (operator's choice) for the recently-added PORTRAIT shelf: Plex's
	// selected art can be overlay-badged; TMDB posters are clean + consistent with Search/Requests.
	// (continue-watching stays on Plex thumbs — those landscape cards want the still, not a poster.)
	const recentTargets = new Map<string, DetailTarget>();
	for (const m of recentItems) {
		const d = detailOf(m);
		if (d) recentTargets.set(`${d.kind}:${d.tmdbId}`, d);
	}
	const tmdbPoster = new Map<string, string>();
	await Promise.all(
		[...recentTargets.values()].map(async (d) => {
			// tight budget (audit): ~18 parallel detail calls must never hold the whole HOME payload
			const r = await callUpstream('jellyseerr', `/api/v1/${d.kind}/${d.tmdbId}`, {
				timeoutMs: 3000
			});
			const pp = r.ok ? str(get(r.json, 'posterPath')) : undefined;
			if (pp) tmdbPoster.set(`${d.kind}:${d.tmdbId}`, `https://image.tmdb.org/t/p/w500${pp}`);
		})
	);
	const cleanPoster = (m: unknown): string | undefined => {
		const d = detailOf(m);
		const t = d ? tmdbPoster.get(`${d.kind}:${d.tmdbId}`) : undefined;
		return t ?? plexImg(get(m, 'thumb')); // TMDB poster, else fall back to the Plex thumb
	};

	// ── recently added ──
	const recentCards = recentItems.map((m) => ({
		...plexCard(m),
		detail: detailOf(m),
		poster: cleanPoster(m)
	}));

	// ── continue watching ──
	const onDeckOk = onDeck.status === 'fulfilled' && onDeck.value.ok;
	const resumeProgress = (m: unknown): number | undefined => {
		const dur = n(get(m, 'duration'));
		const off = n(get(m, 'viewOffset'));
		return dur && off != null ? Math.max(0, Math.min(1, off / dur)) : undefined;
	};
	const onDeckCards: TitleCard[] = onDeckItems.map((m) => ({
		...plexCard(m),
		progress: resumeProgress(m),
		detail: detailOf(m)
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
				progress: heroIsResume ? resumeProgress(heroSrc) : undefined,
				detail: detailOf(heroSrc)
			}
		: null;

	// ── pending requests ──
	const reqOk = requests.status === 'fulfilled' && requests.value.ok;
	let reqData: unknown = { count: 0, items: [] };
	if (reqOk && requests.status === 'fulfilled') {
		const j = requests.value.json;
		const raw = get(j, 'results');
		const results = Array.isArray(raw) ? raw : []; // never trust an unexpected 200 shape
		// Jellyseerr request payloads carry only tmdbId — resolve the human title (audit: the shelf
		// card was showing the requester's name where the media title belongs). Bounded fan-out.
		const reqTitles = new Map<string, string>();
		await Promise.all(
			results.slice(0, 12).map(async (x) => {
				const kind = str(get(x, 'type')) === 'tv' ? 'tv' : 'movie';
				const tmdbId = n(get(get(x, 'media'), 'tmdbId'));
				if (!tmdbId) return;
				const r = await callUpstream('jellyseerr', `/api/v1/${kind}/${tmdbId}`, {
					timeoutMs: 3000
				});
				const title = str(get(r.json, 'title')) ?? str(get(r.json, 'name'));
				if (r.ok && title) reqTitles.set(`${kind}:${tmdbId}`, title);
			})
		);
		reqData = {
			count: n(get(get(j, 'pageInfo'), 'results')) ?? results.length,
			items: results.map((x) => {
				const kind = str(get(x, 'type')) === 'tv' ? 'tv' : 'movie';
				const tmdbId = n(get(get(x, 'media'), 'tmdbId'));
				return {
					id: get(x, 'id'),
					type: str(get(x, 'type')),
					tmdbId,
					title: tmdbId ? reqTitles.get(`${kind}:${tmdbId}`) : undefined,
					status: get(x, 'status'),
					requestedBy: str(get(get(x, 'requestedBy'), 'displayName'))
				};
			})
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
