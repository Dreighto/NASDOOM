// NASDOOM BFF — tiny deterministic fuzzy string toolkit for typo-tolerant search.
//
// TMDB/Jellyseerr have NO typo tolerance (a search for "onepice" returns nothing), so the
// intelligence lives here: normalize + Damerau-Levenshtein against the operator's own owned titles,
// used to REWRITE a mistyped query into the real title before the upstream call. No dependency —
// this is the "small deterministic line of code," ~sub-ms over a couple thousand short titles.

/** Lowercase, strip diacritics + punctuation, collapse whitespace. */
export function normalize(s: string): string {
	return s
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '') // combining diacritics
		.replace(/[^a-z0-9 ]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Normalized with all spaces removed — makes "onepiece" match "one piece" at distance 0. */
export function spaceCollapse(s: string): string {
	return normalize(s).replace(/ /g, '');
}

/**
 * Damerau-Levenshtein edit distance (insert/delete/substitute + adjacent transposition).
 * Transposition matters for fast typing ("teh" -> "the"). Early-exits once distance exceeds `max`.
 */
export function damerauLevenshtein(a: string, b: string, max = Infinity): number {
	if (a === b) return 0;
	const al = a.length;
	const bl = b.length;
	if (!al) return bl;
	if (!bl) return al;
	if (Math.abs(al - bl) > max) return max + 1;

	const prevPrev = new Array<number>(bl + 1);
	let prev = new Array<number>(bl + 1);
	let curr = new Array<number>(bl + 1);
	for (let j = 0; j <= bl; j++) prev[j] = j;

	for (let i = 1; i <= al; i++) {
		curr[0] = i;
		let rowMin = curr[0];
		for (let j = 1; j <= bl; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			let v = Math.min(
				prev[j] + 1, // deletion
				curr[j - 1] + 1, // insertion
				prev[j - 1] + cost // substitution
			);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
				v = Math.min(v, prevPrev[j - 2] + 1); // transposition
			}
			curr[j] = v;
			if (v < rowMin) rowMin = v;
		}
		if (rowMin > max) return max + 1; // whole row past the cap — bail
		for (let j = 0; j <= bl; j++) prevPrev[j] = prev[j];
		[prev, curr] = [curr, prev];
	}
	return prev[bl];
}

/** Length-scaled max edit distance — short queries must match tightly, long ones can drift more. */
export function distanceThreshold(len: number): number {
	if (len < 5) return 1;
	if (len <= 10) return 2;
	return 3;
}
