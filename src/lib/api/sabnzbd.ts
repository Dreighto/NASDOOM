export interface SabQueueItem {
	nzo_id: string;
	filename: string;
	status: string;
	percentage: string;
	mb: string;
	mbleft: string;
	mbmissed: string;
	timeleft: string;
	avg_age: string;
	priority: string | number;
	cat: string;
	script: string;
	unpackopts: string;
	index: number;
}

export interface SabQueue {
	status: string;
	speedlimit: string;
	speedlimit_abs: string;
	paused: boolean;
	noofslots: number;
	noofslots_total: number;
	limit: number;
	start: number;
	speed: string;
	kbpersec: string;
	size: string;
	sizeleft: string;
	mb: string;
	mbleft: string;
	timeleft: string;
	eta: string;
	slots: SabQueueItem[];
	diskspace1?: number;
	diskspacetotal1?: number;
}

export interface SabHistoryItem {
	nzo_id: string;
	name: string;
	filename: string;
	status: string;
	completed: number;
	bytes: number;
	size: string;
	category: string;
	script: string;
	fail_message: string;
	stage_log: { name: string; actions: string[] }[];
	download_time: number;
	storage: string;
}

export interface SabHistory {
	noofslots: number;
	ppslots: number;
	slots: SabHistoryItem[];
}

export interface SabConfigMisc {
	host: string;
	port: number;
	username: string;
	web_dir: string;
	web_color: string;
	enable_https: number;
	https_port: number;
	download_dir: string;
	complete_dir: string;
	bandwidth_max: string;
	bandwidth_perc: number;
}

export interface SabConfig {
	misc: SabConfigMisc;
	categories: {
		name: string;
		pp: string;
		script: string;
		dir: string;
		newzbin: string;
		priority: number;
	}[];
	servers: {
		host: string;
		port: number;
		username: string;
		connections: number;
		ssl: number;
		enable: number;
	}[];
}

const BASE = '/api/sabnzbd/api';

async function apiFetch<T>(params: Record<string, string | number>): Promise<T> {
	const qs = new URLSearchParams({
		output: 'json',
		...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))
	});
	const res = await fetch(`${BASE}?${qs}`);
	if (!res.ok) throw new Error(`SABnzbd fetch failed: ${res.status} ${res.statusText}`);
	return res.json() as Promise<T>;
}

export async function getQueue(): Promise<SabQueue> {
	const data = await apiFetch<{ queue: SabQueue }>({ mode: 'queue' });
	return data.queue;
}

export async function getHistory(limit = 20): Promise<SabHistory> {
	const data = await apiFetch<{ history: SabHistory }>({ mode: 'history', limit });
	return data.history;
}

export async function pauseQueue(): Promise<void> {
	await apiFetch<{ status: boolean }>({ mode: 'pause' });
}

export async function resumeQueue(): Promise<void> {
	await apiFetch<{ status: boolean }>({ mode: 'resume' });
}

export async function deleteItem(nzoId: string): Promise<void> {
	await apiFetch<{ status: boolean }>({ mode: 'queue', name: 'delete', value: nzoId });
}

export async function getConfig(): Promise<SabConfig> {
	const data = await apiFetch<{ config: SabConfig }>({ mode: 'get_config' });
	return data.config;
}

export async function restartSabnzbd(): Promise<void> {
	await apiFetch<{ status: boolean }>({ mode: 'restart' });
}
