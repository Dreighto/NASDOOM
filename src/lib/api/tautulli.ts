export interface TautulliUser {
	user_id: number;
	username: string;
	friendly_name: string;
	email: string;
	is_active: number;
	is_admin: number;
	is_home_user: number;
	is_allow_sync: number;
	is_restricted: number;
	thumb: string;
	plays: number;
	duration: number;
	last_seen: number;
	last_played: string;
	days_since_last_seen: number;
	last_watched: string;
}

export interface TautulliHistoryItem {
	id: number;
	date: number;
	started: number;
	stopped: number;
	duration: number;
	paused_counter: number;
	user_id: number;
	user: string;
	friendly_name: string;
	platform: string;
	product: string;
	player: string;
	ip_address: string;
	live: number;
	machine_id: string;
	location: string;
	secure: number;
	relayed: number;
	media_type: string;
	rating_key: number;
	parent_rating_key: number;
	grandparent_rating_key: number;
	full_title: string;
	title: string;
	parent_title: string;
	grandparent_title: string;
	original_title: string;
	year: number;
	media_index: number;
	parent_media_index: number;
	thumb: string;
	originally_available_at: string;
	guid: string;
	transcode_decision: string;
	percent_complete: number;
	watched_status: number;
	group_count: number;
	group_ids: string;
	state: string;
	session_key: string;
}

export interface TautulliHomeStat {
	stat_id: string;
	stat_type: string;
	rows: TautulliHomeStatRow[];
}

export interface TautulliHomeStatRow {
	title: string;
	total_plays?: number;
	total_duration?: number;
	users_watched?: number;
	rating_key?: number;
	user?: string;
	friendly_name?: string;
	platform?: string;
	[key: string]: unknown;
}

export type TautulliHomeStats = TautulliHomeStat[];

interface TautulliEnvelope<T> {
	response: {
		result: string;
		data: T;
	};
}

interface TautulliUsersTableData {
	recordsFiltered: number;
	recordsTotal: number;
	data: TautulliUser[];
}

interface TautulliHistoryData {
	recordsFiltered: number;
	recordsTotal: number;
	data: TautulliHistoryItem[];
}

async function tautulliFetch<T>(cmd: string, extra = ''): Promise<TautulliEnvelope<T>> {
	const res = await fetch(`/api/tautulli/api/v2?cmd=${cmd}&output=json${extra}`);
	if (!res.ok) throw new Error(`Tautulli ${cmd} → ${res.status}`);
	return res.json() as Promise<TautulliEnvelope<T>>;
}

export async function getUserStats(): Promise<TautulliUser[]> {
	const json = await tautulliFetch<TautulliUsersTableData>('get_users_table');
	return json.response.data.data;
}

export async function getInactiveUsers(days: number): Promise<TautulliUser[]> {
	const users = await getUserStats();
	return users.filter((u) => u.days_since_last_seen > days);
}

export async function getPlayHistory(params?: { limit?: number }): Promise<TautulliHistoryItem[]> {
	const length = params?.limit ?? 25;
	const json = await tautulliFetch<TautulliHistoryData>('get_history', `&length=${length}`);
	return json.response.data.data;
}

export async function getHomeStats(): Promise<TautulliHomeStats> {
	const json = await tautulliFetch<TautulliHomeStats>('get_home_stats');
	return json.response.data;
}

export async function restartTautulli(): Promise<void> {
	await tautulliFetch<null>('restart');
}
