// NASDOOM BFF — CONTROL surface (the operator's status + settings panel).
//
// One call → the service health rollup (reused from health.ts) + degradation Sections for
// profiles (arr quality profiles + root folders, feeding OMNI's add picker), storage (pool
// FREE and TOTAL from arr /diskspace so the operator can see % full), and friends (the
// Jellyseerr users who can request). Each section degrades independently (C7): a single arr
// down → that section reports 'degraded', not a silent 'ok' over empty data.

import { getHealth } from './health';
import { callUpstream } from './upstream';
import { section, sectionFrom } from './envelope';
import type { Section, SectionStatus, HealthResponse, ServiceId } from './types';

const get = (o: unknown, k: string): unknown =>
	o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined;
const num = (v: unknown): number | undefined => {
	const x = Number(v);
	return Number.isFinite(x) ? x : undefined;
};
const str = (v: unknown): string | undefined => (v == null ? undefined : String(v));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

interface Profile {
	id: number;
	name: string;
}
interface RootFolder {
	path: string;
	freeBytes: number;
	accessible: boolean;
}
interface Disk {
	path: string;
	freeBytes: number;
	totalBytes: number;
}
interface ArrData {
	qpOk: boolean;
	rfOk: boolean;
	dsOk: boolean;
	profiles: Profile[];
	rootFolders: RootFolder[];
	disks: Disk[];
}

async function arrData(service: ServiceId): Promise<ArrData> {
	const [qp, rf, ds] = await Promise.allSettled([
		callUpstream(service, '/api/v3/qualityprofile'),
		callUpstream(service, '/api/v3/rootfolder'),
		callUpstream(service, '/api/v3/diskspace')
	]);
	const qpJson = qp.status === 'fulfilled' && qp.value.ok ? qp.value.json : undefined;
	const rfJson = rf.status === 'fulfilled' && rf.value.ok ? rf.value.json : undefined;
	const dsJson = ds.status === 'fulfilled' && ds.value.ok ? ds.value.json : undefined;
	return {
		qpOk: Array.isArray(qpJson),
		rfOk: Array.isArray(rfJson),
		dsOk: Array.isArray(dsJson),
		profiles: arr(qpJson).map((p) => ({
			id: num(get(p, 'id')) ?? 0,
			name: str(get(p, 'name')) ?? ''
		})),
		rootFolders: arr(rfJson).map((r) => ({
			path: str(get(r, 'path')) ?? '',
			freeBytes: num(get(r, 'freeSpace')) ?? 0,
			accessible: get(r, 'accessible') !== false
		})),
		disks: arr(dsJson).map((d) => ({
			path: str(get(d, 'path')) ?? '',
			freeBytes: num(get(d, 'freeSpace')) ?? 0,
			totalBytes: num(get(d, 'totalSpace')) ?? 0
		}))
	};
}

interface Friend {
	id: number;
	name: string;
	requestCount: number;
	defaultProfileId: number | null; // firm v1 per-friend default (D2); BFF-managed value deferred
}
async function friends(): Promise<{ ok: boolean; data: Friend[] }> {
	const r = await callUpstream('jellyseerr', '/api/v1/user', {
		query: { take: '50', sort: 'requests' }
	});
	if (!r.ok) return { ok: false, data: [] };
	return {
		ok: true,
		data: arr(get(r.json, 'results')).map((u) => ({
			id: num(get(u, 'id')) ?? 0,
			name: str(get(u, 'displayName')) ?? 'Someone',
			requestCount: num(get(u, 'requestCount')) ?? 0,
			defaultProfileId: null
		}))
	};
}

interface Pool {
	freeBytes: number;
	totalBytes: number;
	percentFull: number;
	paths: string[];
}

export interface ControlResponse {
	generatedAt: string;
	health: HealthResponse | null;
	sections: Section<unknown>[];
}

// both ok → 'ok'; exactly one ok → 'degraded'; neither → 'error'
function pairStatus(a: boolean, b: boolean): SectionStatus {
	if (a && b) return 'ok';
	if (a || b) return 'degraded';
	return 'error';
}

const SYSTEM_MOUNTS = new Set(['/', '/config']);
const isSystemPath = (p: string) => SYSTEM_MOUNTS.has(p) || p.startsWith('/downloads');

export async function getControl(): Promise<ControlResponse> {
	const [healthR, radarrR, sonarrR, friendsR] = await Promise.allSettled([
		getHealth(),
		arrData('radarr'),
		arrData('sonarr'),
		friends()
	]);

	const health = healthR.status === 'fulfilled' ? healthR.value : null;
	const empty: ArrData = {
		qpOk: false,
		rfOk: false,
		dsOk: false,
		profiles: [],
		rootFolders: [],
		disks: []
	};
	const radarr = radarrR.status === 'fulfilled' ? radarrR.value : empty;
	const sonarr = sonarrR.status === 'fulfilled' ? sonarrR.value : empty;
	const fr = friendsR.status === 'fulfilled' ? friendsR.value : { ok: false, data: [] as Friend[] };

	// storage from /diskspace (carries totalSpace → % full). Keep only the MEDIA roots: prefer
	// the paths the arrs actually root in; fall back to dropping system mounts (/, /config,
	// /downloads). Collapse by exact totalBytes — the four media roots share one mergerfs pool.
	const mediaPaths = new Set([...radarr.rootFolders, ...sonarr.rootFolders].map((r) => r.path));
	const allDisks = [...radarr.disks, ...sonarr.disks].filter((d) =>
		mediaPaths.size ? mediaPaths.has(d.path) : !isSystemPath(d.path)
	);
	const poolMap = new Map<number, Pool>();
	for (const d of allDisks) {
		const e = poolMap.get(d.totalBytes) ?? {
			freeBytes: d.freeBytes,
			totalBytes: d.totalBytes,
			percentFull: 0,
			paths: []
		};
		if (!e.paths.includes(d.path)) e.paths.push(d.path);
		poolMap.set(d.totalBytes, e);
	}
	const storage = [...poolMap.values()].map((p) => ({
		...p,
		percentFull: p.totalBytes ? Math.round((100 * (p.totalBytes - p.freeBytes)) / p.totalBytes) : 0
	}));

	// the profiles section carries BOTH quality profiles and root folders — an arr is only
	// fully healthy here when both loaded (else the add-picker silently gets empty root folders)
	const profilesStatus = pairStatus(radarr.qpOk && radarr.rfOk, sonarr.qpOk && sonarr.rfOk);
	const storageStatus = pairStatus(radarr.dsOk, sonarr.dsOk);

	return {
		generatedAt: new Date().toISOString(),
		health,
		sections: [
			section('profiles', profilesStatus, {
				radarr: { profiles: radarr.profiles, rootFolders: radarr.rootFolders },
				sonarr: { profiles: sonarr.profiles, rootFolders: sonarr.rootFolders }
			}),
			section('storage', storageStatus, storage),
			sectionFrom('friends', fr.ok, fr.data)
		]
	};
}
