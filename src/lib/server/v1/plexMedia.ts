// NASDOOM BFF — Plex media detail: the "Versions & Files" breakdown (resolution / HDR / codecs /
// audio channels / languages / subtitles / file size) + non-destructive watch-state (mark watched,
// reset progress). All by Plex ratingKey. HARD RULE: no destructive Plex calls (no DELETE metadata,
// no emptyTrash, no refresh that clobbers). Only reads + the safe scrobble endpoints.

import { callUpstream } from './upstream';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function sizeText(bytes?: number): string {
	if (!bytes || bytes <= 0) return '—';
	const gb = bytes / 1e9;
	return gb >= 1 ? `${gb.toFixed(2)} GB` : `${Math.round(bytes / 1e6)} MB`;
}

export interface PlexVersion {
	resolution?: string; // "4K", "1080p"…
	videoCodec?: string;
	dynamicRange?: string; // "Dolby Vision" | "HDR10" | "SDR"
	audioCodec?: string;
	audioChannels?: number;
	bitrateKbps?: number;
	container?: string;
	sizeText: string;
	audioLanguages: string[];
	subtitleLanguages: string[];
	file?: string;
}
export interface PlexMediaDetail {
	title?: string;
	watched: boolean;
	viewOffsetMs?: number;
	versions: PlexVersion[];
}

function prettyRes(r?: string): string | undefined {
	if (!r) return undefined;
	if (r === '4k' || r === '2160') return '4K';
	if (/^\d+$/.test(r)) return `${r}p`;
	return r.toUpperCase();
}

function dynamicRange(videoStream: unknown): string {
	if (get(videoStream, 'DOVIPresent') === true || get(videoStream, 'DOVIPresent') === '1')
		return 'Dolby Vision';
	const trc = str(get(videoStream, 'colorTrc'));
	if (trc === 'smpte2084' || trc === 'arib-std-b67') return 'HDR10';
	return 'SDR';
}

export async function getPlexMetadata(ratingKey: string): Promise<PlexMediaDetail | null> {
	if (!/^\d+$/.test(ratingKey)) return null;
	const r = await callUpstream('plex', `/library/metadata/${ratingKey}`, {
		accept: 'application/json'
	});
	const meta = get(get(r.json, 'MediaContainer'), 'Metadata');
	const m = Array.isArray(meta) ? meta[0] : undefined;
	if (!m) return null;

	const versions: PlexVersion[] = arr(get(m, 'Media')).map((media) => {
		const parts = arr(get(media, 'Part'));
		const part = parts[0];
		const streams = arr(get(part, 'Stream'));
		const video = streams.find((s) => num(get(s, 'streamType')) === 1);
		const audioLanguages = [
			...new Set(
				streams
					.filter((s) => num(get(s, 'streamType')) === 2)
					.map((s) => str(get(s, 'language')))
					.filter((x): x is string => !!x)
			)
		];
		const subtitleLanguages = [
			...new Set(
				streams
					.filter((s) => num(get(s, 'streamType')) === 3)
					.map((s) => str(get(s, 'language')))
					.filter((x): x is string => !!x)
			)
		];
		return {
			resolution: prettyRes(str(get(media, 'videoResolution'))),
			videoCodec: str(get(media, 'videoCodec'))?.toUpperCase(),
			dynamicRange: video ? dynamicRange(video) : undefined,
			audioCodec: str(get(media, 'audioCodec'))?.toUpperCase(),
			audioChannels: num(get(media, 'audioChannels')),
			bitrateKbps: num(get(media, 'bitrate')),
			container: str(get(media, 'container')),
			sizeText: sizeText(num(get(part, 'size'))),
			audioLanguages,
			subtitleLanguages,
			file: str(get(part, 'file'))
		};
	});

	return {
		title: str(get(m, 'title')),
		watched: (num(get(m, 'viewCount')) ?? 0) > 0,
		viewOffsetMs: num(get(m, 'viewOffset')),
		versions
	};
}

/** Mark watched / unwatched (Plex scrobble — safe, no file touch). */
export async function setWatched(
	ratingKey: string,
	watched: boolean
): Promise<{ ok: boolean; error?: string }> {
	if (!/^\d+$/.test(ratingKey)) return { ok: false, error: 'bad_rating_key' };
	const path = watched ? '/:/scrobble' : '/:/unscrobble';
	const r = await callUpstream('plex', path, {
		query: { key: ratingKey, identifier: 'com.plexapp.plugins.library' }
	});
	return { ok: r.ok, error: r.ok ? undefined : (r.error ?? 'scrobble_failed') };
}
