// NASDOOM BFF — CONTROL surface (the operator's status + settings panel).
//
// One call → the service health rollup (reused from health.ts) + degradation Sections for
// profiles (arr quality profiles + root folders, feeding OMNI's add picker and per-friend
// overrides), storage (free space on the pool, from rootFolder.freeSpace), and friends (the
// Jellyseerr users who can request). One dead upstream degrades its section only (C7).

import { getHealth } from './health';
import { callUpstream } from './upstream';
import { sectionFrom } from './envelope';
import type { Section, HealthResponse, ServiceId } from './types';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));

interface Profile {
	id: number;
	name: string;
}
interface RootFolder {
	path: string;
	freeBytes: number;
	accessible: boolean;
}
interface ArrProfiles {
	profiles: Profile[];
	rootFolders: RootFolder[];
}

async function arrProfiles(service: ServiceId): Promise<{ ok: boolean; data: ArrProfiles }> {
	const [qp, rf] = await Promise.allSettled([
		callUpstream(service, '/api/v3/qualityprofile'),
		callUpstream(service, '/api/v3/rootfolder')
	]);
	const qpOk = qp.status === 'fulfilled' && qp.value.ok && Array.isArray(qp.value.json);
	const profiles: Profile[] = qpOk
		? (qp as PromiseFulfilledResult<{ json: unknown[] }>).value.json.map((p) => ({
				id: num(get(p, 'id')) ?? 0,
				name: str(get(p, 'name')) ?? ''
			}))
		: [];
	const rfOk = rf.status === 'fulfilled' && rf.value.ok && Array.isArray(rf.value.json);
	const rootFolders: RootFolder[] = rfOk
		? (rf as PromiseFulfilledResult<{ json: unknown[] }>).value.json.map((r) => ({
				path: str(get(r, 'path')) ?? '',
				freeBytes: num(get(r, 'freeSpace')) ?? 0,
				accessible: get(r, 'accessible') !== false
			}))
		: [];
	return { ok: qpOk, data: { profiles, rootFolders } };
}

interface Friend {
	id: number;
	name: string;
	requestCount: number;
}
async function friends(): Promise<{ ok: boolean; data: Friend[] }> {
	const r = await callUpstream('jellyseerr', '/api/v1/user', {
		query: { take: '50', sort: 'requests' }
	});
	if (!r.ok) return { ok: false, data: [] };
	const results = get(r.json, 'results');
	const list: Friend[] = Array.isArray(results)
		? results.map((u) => ({
				id: num(get(u, 'id')) ?? 0,
				name: str(get(u, 'displayName')) ?? 'Someone',
				requestCount: num(get(u, 'requestCount')) ?? 0
			}))
		: [];
	return { ok: true, data: list };
}

interface Pool {
	freeBytes: number;
	accessible: boolean;
	paths: string[];
}

export interface ControlResponse {
	generatedAt: string;
	health: HealthResponse | null;
	sections: Section<unknown>[];
}

export async function getControl(): Promise<ControlResponse> {
	const [healthR, radarrR, sonarrR, friendsR] = await Promise.allSettled([
		getHealth(),
		arrProfiles('radarr'),
		arrProfiles('sonarr'),
		friends()
	]);

	const health = healthR.status === 'fulfilled' ? healthR.value : null;
	const empty = { ok: false, data: { profiles: [], rootFolders: [] } };
	const radarr = radarrR.status === 'fulfilled' ? radarrR.value : empty;
	const sonarr = sonarrR.status === 'fulfilled' ? sonarrR.value : empty;
	const fr = friendsR.status === 'fulfilled' ? friendsR.value : { ok: false, data: [] as Friend[] };

	// storage: the arr root folders all sit on the one mergerfs pool, so they report the same
	// free space — collapse by GB bucket into a single pool row rather than four identical ones.
	const allRoots = [...radarr.data.rootFolders, ...sonarr.data.rootFolders];
	const poolMap = new Map<number, Pool>();
	for (const rfd of allRoots) {
		const bucket = Math.round(rfd.freeBytes / 1_000_000_000);
		const e = poolMap.get(bucket) ?? {
			freeBytes: rfd.freeBytes,
			accessible: rfd.accessible,
			paths: []
		};
		if (!e.paths.includes(rfd.path)) e.paths.push(rfd.path);
		e.accessible = e.accessible && rfd.accessible;
		poolMap.set(bucket, e);
	}
	const storage = [...poolMap.values()];

	return {
		generatedAt: new Date().toISOString(),
		health,
		sections: [
			sectionFrom('profiles', radarr.ok || sonarr.ok, { radarr: radarr.data, sonarr: sonarr.data }),
			sectionFrom('storage', radarr.ok || sonarr.ok, storage),
			sectionFrom('friends', fr.ok, fr.data)
		]
	};
}
