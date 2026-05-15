const BASE = '/api/prowlarr/api/v1';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const res = await fetch(`${BASE}${path}`, {
		headers: { 'Content-Type': 'application/json' },
		...init
	});
	if (!res.ok) throw new Error(`Prowlarr ${init?.method ?? 'GET'} ${path} → ${res.status}`);
	if (res.status === 204 || res.headers.get('Content-Length') === '0') return undefined as T;
	return res.json() as Promise<T>;
}

export interface Indexer {
	id: number;
	name: string;
	enable: boolean;
	protocol: string;
	supportsRss: boolean;
	supportsSearch: boolean;
}

export function getIndexers(): Promise<Indexer[]> {
	return request<Indexer[]>('/indexer');
}

export function restartProwlarr(): Promise<void> {
	return request<void>('/system/restart', { method: 'POST', body: '{}' });
}
