export interface SabnzbdSlot {
	nzo_id: string;
	filename: string;
	size: string;
	sizeleft: string;
	percentage: string;
	status: string;
	timeleft: string;
}

export interface SabnzbdHistorySlot {
	nzo_id: string;
	name: string;
	completed: number;
	size: string;
	status: string;
	storage: string;
}

export interface SabnzbdQueueResponse {
	queue: {
		status: string;
		speed: string;
		timeleft: string;
		size: string;
		sizeleft: string;
		paused: boolean;
		diskspace1: string; // Free space in GB
		diskspace2: string; // Total space in GB
		slots: SabnzbdSlot[];
	};
}

export interface SabnzbdHistoryResponse {
	history: {
		slots: SabnzbdHistorySlot[];
	};
}

async function fetchJson<T>(url: string): Promise<T> {
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`SABnzbd request failed: ${response.statusText}`);
	}
	return response.json() as Promise<T>;
}

export async function getQueue(): Promise<SabnzbdQueueResponse | null> {
	try {
		return await fetchJson<SabnzbdQueueResponse>('/api/sabnzbd?mode=queue');
	} catch (e) {
		console.error('SABnzbd getQueue failed:', e);
		return null;
	}
}

export async function getHistory(): Promise<SabnzbdHistoryResponse | null> {
	try {
		return await fetchJson<SabnzbdHistoryResponse>('/api/sabnzbd?mode=history');
	} catch (e) {
		console.error('SABnzbd getHistory failed:', e);
		return null;
	}
}

export async function pauseQueue(): Promise<boolean> {
	try {
		const res = await fetchJson<{ status: boolean }>('/api/sabnzbd?mode=pause');
		return res?.status ?? true;
	} catch (e) {
		console.error('SABnzbd pauseQueue failed:', e);
		return false;
	}
}

export async function resumeQueue(): Promise<boolean> {
	try {
		const res = await fetchJson<{ status: boolean }>('/api/sabnzbd?mode=resume');
		return res?.status ?? true;
	} catch (e) {
		console.error('SABnzbd resumeQueue failed:', e);
		return false;
	}
}

export async function deleteItem(id: string): Promise<boolean> {
	try {
		const res = await fetchJson<{ status: boolean }>(`/api/sabnzbd?mode=queue&name=delete&value=${id}`);
		return res?.status ?? true;
	} catch (e) {
		console.error('SABnzbd deleteItem failed:', e);
		return false;
	}
}
