// NASDOOM BFF — unified domain model (v1).
//
// This is the server-side type spine the iOS app speaks. Full spec lives in the
// NASDOOM design set (~/dev/nas/app/design/): backend-architecture.md (the model),
// api-contract.md (the wire shapes), 00-backend-blueprint.md (the binding rulings).
//
// Hard constraints baked in here (see 00-backend-blueprint):
//   C1 Usenet-only — SAB + NZBGet, no torrent client ever.
//   C2 QUEUE is two lanes (download + arr-import); 'transcode' is reserved, not built.
//   C3 per-item speed cap is impossible on Usenet — global cap only.

// ─────────────────────────── Response envelope ───────────────────────────

/** Partial-degradation envelope: one upstream failing must NOT fail the whole response. */
export type SectionStatus = 'ok' | 'degraded' | 'error';

export interface Section<T> {
	id: string;
	status: SectionStatus;
	data: T | null;
	error?: ApiError;
}

export interface ApiError {
	code: string;
	message: string;
	detail?: string;
}

// ─────────────────────────── Service health ───────────────────────────

export type ServiceId =
	| 'plex'
	| 'sonarr'
	| 'radarr'
	| 'prowlarr'
	| 'sabnzbd'
	| 'nzbget'
	| 'tautulli'
	| 'jellyseerr'
	| 'adguard'
	| 'uptimekuma'
	| 'gotify'
	| 'glances'
	| 'scrutiny'
	| 'portainer';

export interface ServiceHealth {
	id: ServiceId;
	/** false when the service has no URL in env (e.g. NZBGet is wired but dormant) */
	configured: boolean;
	reachable: boolean;
	/** round-trip milliseconds; null when unreachable */
	ms: number | null;
	/** e.g. an upstream version string, when the probe returns one */
	detail?: string;
	error?: string;
}

export interface HealthResponse {
	generatedAt: string;
	services: ServiceHealth[];
	summary: { total: number; reachable: number; down: number; notConfigured: number };
}

// ─────────────────────────── Queue (lands in step 2) ───────────────────────────

/** Two real lanes today. 'transcode' is reserved for a future lane (Tdarr is not running). */
export type QueueSource = 'sab' | 'nzbget' | 'arr-import' | 'transcode';

export type QueueStatus =
	| 'queued'
	| 'downloading'
	| 'paused'
	| 'importing'
	| 'completed'
	| 'failed'
	| 'stalled';

/**
 * Unified queue item. The download lane (SAB/NZBGet) and the arr-import lane join on
 * `downloadId` — the universal key (SAB nzo_id | NZBGet NZBID == the arr's downloadId).
 * `canSpeedCap` is always false: Usenet has no per-item speed cap (global only, C3).
 */
export interface QueueItem {
	id: string;
	downloadId?: string;
	source: QueueSource;
	title: string;
	status: QueueStatus;
	/** granular pipeline stage for transparency (drives the live timeline): 'downloading' |
	 *  'verifying' | 'repairing' | 'extracting' | 'moving' | 'importpending' | 'importblocked' |
	 *  'importing' | 'queued' | 'paused' | 'done' | 'failed'. `status` stays coarse for back-compat. */
	stage?: string;
	/** set only when stage === 'importblocked' — the arr's own explanation (from statusMessages /
	 *  errorMessage) for why it won't import, e.g. "Not a Custom Format upgrade for existing movie
	 *  file(s)." Surfaced directly in the UI instead of leaving the item looking like a stuck download. */
	blockReason?: string;
	/** 0..1 */
	progress: number;
	sizeBytes?: number;
	bytesRemaining?: number;
	speedBytesPerSec?: number;
	etaSeconds?: number | null;
	/** SAB/NZBGet only; arr-import has no priority handle */
	priority?: number | null;
	canSpeedCap: false;
	/** poster art (from the arr's series/movie images) so the queue + Live Activity can show the title */
	poster?: string;
	/** completed items only: imported into the library + added to Plex (from arr history) */
	inPlex?: boolean;
	/** ISO time the import completed (drives the "Recently added" ordering) */
	completedAt?: string;
	tmdbId?: number;
	/** release quality (e.g. "Bluray-1080p") + whether this was a quality upgrade vs a fresh grab */
	quality?: string;
	isUpgrade?: boolean;
}
