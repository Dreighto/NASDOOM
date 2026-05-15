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

export async function getUserStats(): Promise<TautulliUser[]> {
	const res = await fetch('/api/tautulli/api/v2?cmd=get_users_table&output=json');
	const json = (await res.json()) as TautulliEnvelope<TautulliUsersTableData>;
	return json.response.data.data;
}

export async function getInactiveUsers(days: number): Promise<TautulliUser[]> {
	const users = await getUserStats();
	return users.filter((u) => u.days_since_last_seen > days);
}

export async function getPlayHistory(params?: { limit?: number }): Promise<TautulliHistoryItem[]> {
	const length = params?.limit ?? 25;
	const res = await fetch(`/api/tautulli/api/v2?cmd=get_history&output=json&length=${length}`);
	const json = (await res.json()) as TautulliEnvelope<TautulliHistoryData>;
	return json.response.data.data;
}

export async function getHomeStats(): Promise<TautulliHomeStats> {
	const res = await fetch('/api/tautulli/api/v2?cmd=get_home_stats&output=json');
	const json = (await res.json()) as TautulliEnvelope<TautulliHomeStats>;
	return json.response.data;
}
