// GET /v1/library?kind=movie|tv|anime&sort=title|added|size|monitored&desc=&monitored=&missing=&q=&start=&size=
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getLibrary, type LibraryKind, type LibrarySort } from '$lib/server/v1/library';
import { jsonError } from '$lib/server/v1/envelope';

const KINDS: LibraryKind[] = ['movie', 'tv', 'anime'];
const SORTS: LibrarySort[] = ['title', 'added', 'size', 'monitored'];

export const GET: RequestHandler = async ({ url }) => {
	const kind = url.searchParams.get('kind') as LibraryKind | null;
	if (!kind || !KINDS.includes(kind))
		return jsonError('bad_kind', 'kind must be movie, tv, or anime', 400);

	const sortRaw = url.searchParams.get('sort') as LibrarySort | null;
	const sort = sortRaw && SORTS.includes(sortRaw) ? sortRaw : 'title';
	const intParam = (name: string): number | undefined => {
		const v = url.searchParams.get(name);
		return v && Number.isFinite(Number(v)) ? Number(v) : undefined;
	};

	const page = await getLibrary({
		kind,
		sort,
		desc: url.searchParams.get('desc') === 'true' ? true : undefined,
		monitoredOnly: url.searchParams.get('monitored') === 'true',
		missingOnly: url.searchParams.get('missing') === 'true',
		q: url.searchParams.get('q') ?? undefined,
		start: intParam('start'),
		size: intParam('size')
	});
	return json(page);
};
