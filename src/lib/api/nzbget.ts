export interface NzbgetGroup {
	NZBID: number;
	NZBName: string;
	FileSizeMB: number;
	RemainingSizeMB: number;
	PercentFinished: number;
	Status: string;
}

export interface NzbgetHistoryItem {
	ID: number;
	Name: string;
	Status: string;
	FileSizeMB: number;
	DownloadTimeSec: number;
}

async function callRpc<T>(method: string, params: any[] = []): Promise<T> {
	const response = await fetch('/api/nzbget/jsonrpc', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			version: '1.1',
			method,
			params
		})
	});
	if (!response.ok) {
		throw new Error(`NZBGet RPC request failed: ${response.statusText}`);
	}
	const json = await response.json();
	return json.result as T;
}

export async function listGroups(): Promise<NzbgetGroup[]> {
	try {
		return await callRpc<NzbgetGroup[]>('listgroups');
	} catch (e) {
		console.error('NZBGet listGroups failed:', e);
		return [];
	}
}

export async function getHistory(): Promise<NzbgetHistoryItem[]> {
	try {
		return await callRpc<NzbgetHistoryItem[]>('history');
	} catch (e) {
		console.error('NZBGet getHistory failed:', e);
		return [];
	}
}

export async function pauseDownload(): Promise<boolean> {
	try {
		return await callRpc<boolean>('pausedownload');
	} catch (e) {
		console.error('NZBGet pauseDownload failed:', e);
		return false;
	}
}

export async function resumeDownload(): Promise<boolean> {
	try {
		return await callRpc<boolean>('resumedownload');
	} catch (e) {
		console.error('NZBGet resumeDownload failed:', e);
		return false;
	}
}
