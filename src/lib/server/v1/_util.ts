// Shared v1 BFF helpers. Keep variants separate; callers rely on these exact semantics.

/** Safely read an object property, returning undefined for non-objects. */
export const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;

/** Parse a finite number; returns 0 when parsing fails. */
export const num = (v: unknown): number => {
	const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
	return Number.isFinite(n) ? n : 0;
};

/** Coerce with Number() and return only finite numbers. */
export const numOrUndef = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};

/** Preserve gate.ts' legacy number/string-only coercion, including NaN for bad strings. */
export const numFromNumberOrString = (v: unknown): number | undefined =>
	typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : undefined;

/** Coerce any non-nullish value to a string. */
export const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

/** Return a string only when the input is already a string. */
export const strIfString = (v: unknown): string | undefined =>
	typeof v === 'string' ? v : undefined;

/** TMDB poster base used by Jellyseerr/TMDB poster paths. */
export const TMDB_IMG = 'https://image.tmdb.org/t/p/w500';

/** Prefix a TMDB poster path with the w500 image base. */
export const tmdbPoster = (p: unknown): string | undefined => {
	const s = str(p);
	return s ? `${TMDB_IMG}${s}` : undefined;
};

/** Return the poster URL for the first arr image whose coverType is poster, preferring the
 *  CDN-hosted remoteUrl and falling back to the arr-local url when remoteUrl is absent. */
export const arrPoster = (images: unknown): string | undefined => {
	if (!Array.isArray(images)) return undefined;
	const poster = images.find((im) => str(get(im, 'coverType')) === 'poster');
	return str(get(poster, 'remoteUrl')) ?? str(get(poster, 'url'));
};
