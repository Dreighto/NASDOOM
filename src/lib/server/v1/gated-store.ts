// NASDOOM BFF — gated-request attribution store.
//
// The storage gate holds a title in Sonarr/Radarr (nd-gated tag) until the operator approves. WHO
// asked (a friend via the helper bot, or the operator) is pure NASDOOM-side data — recorded here,
// keyed by "{service}:{arrId}", read back when surfacing gated items, cleared on approve/decline.
// Runtime state (gitignored, like push-tokens.json).

import fs from 'node:fs';
import path from 'node:path';

const STORE_PATH = process.env.GATED_STORE_PATH ?? path.resolve('data', 'gated-requests.json');

export interface GatedEntry {
	requestedBy: string;
	since: string; // ISO timestamp
}

type Store = Record<string, GatedEntry>;

function read(): Store {
	try {
		return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Store;
	} catch {
		return {};
	}
}

function write(s: Store): void {
	fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
	fs.writeFileSync(STORE_PATH, JSON.stringify(s, null, 2), 'utf8');
}

const key = (service: 'sonarr' | 'radarr', arrId: number) => `${service}:${arrId}`;

export function recordGated(
	service: 'sonarr' | 'radarr',
	arrId: number,
	requestedBy: string,
	since: string
): void {
	if (!requestedBy) return;
	const s = read();
	s[key(service, arrId)] = { requestedBy, since };
	write(s);
}

export function gatedRequester(
	service: 'sonarr' | 'radarr',
	arrId: number
): GatedEntry | undefined {
	return read()[key(service, arrId)];
}

export function clearGated(service: 'sonarr' | 'radarr', arrId: number): void {
	const s = read();
	if (delete s[key(service, arrId)]) write(s);
}
