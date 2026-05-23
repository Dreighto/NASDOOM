export interface TautulliSession {
	session_key: string;
	title: string;
	type: string;
	grandparent_title?: string;
	user: string;
	state: string;
	progress_percent: number;
	product: string;
	quality: string;
}

export interface TautulliHomeStat {
	stat_id: string;
	stat_name: string;
	rows: Array<{
		title?: string;
		user?: string;
		play_count: number;
	}>;
}

export interface TautulliUserRow {
	user_id: string;
	username: string;
	play_count: number;
	last_seen: number; // Unix timestamp
	is_active: boolean;
}

export interface TautulliPlayHistory {
	categories: string[]; // Dates
	series: Array<{
		name: string;
		data: number[]; // Play counts
	}>;
}

interface TautulliResponse<T> {
	response: {
		data: T;
		result: string;
		message?: string;
	};
}

async function fetchJson<T>(cmd: string): Promise<T> {
	const response = await fetch(`/api/tautulli/api/v2?cmd=${cmd}`);
	if (!response.ok) {
		throw new Error(`Tautulli API failed: ${response.statusText}`);
	}
	const json = await response.json() as TautulliResponse<T>;
	return json.response.data;
}

export async function getActivity(): Promise<{ stream_count: string; sessions: TautulliSession[] }> {
	try {
		return await fetchJson<{ stream_count: string; sessions: TautulliSession[] }>('get_activity');
	} catch (e) {
		console.error('Tautulli getActivity failed:', e);
		return { stream_count: '0', sessions: [] };
	}
}

export async function getHomeStats(): Promise<TautulliHomeStat[]> {
	try {
		return await fetchJson<TautulliHomeStat[]>('get_home_stats');
	} catch (e) {
		console.error('Tautulli getHomeStats failed:', e);
		return [];
	}
}

export async function getPlaysByDate(): Promise<TautulliPlayHistory> {
	try {
		return await fetchJson<TautulliPlayHistory>('get_plays_by_date');
	} catch (e) {
		console.error('Tautulli getPlaysByDate failed:', e);
		return { categories: [], series: [] };
	}
}

export async function getUsersTable(): Promise<TautulliUserRow[]> {
	try {
		const res = await fetchJson<{ data: TautulliUserRow[] }>('get_users_table');
		return res?.data || [];
	} catch (e) {
		console.error('Tautulli getUsersTable failed:', e);
		return [];
	}
}
