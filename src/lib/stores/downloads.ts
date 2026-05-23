import { getQueue as getSabQueue } from '../api/sabnzbd';
import { listGroups as getNzbGroups } from '../api/nzbget';

export interface DownloadItem {
	id: string;
	name: string;
	source: 'sabnzbd' | 'nzbget';
	status: 'downloading' | 'paused' | 'queued';
	progressPercent: number;
	sizeTotal: number; // in GB
	sizeRemaining: number; // in GB
	speedMBps: number;
	etaSeconds: number | null;
}

class DownloadsStore {
	list = $state<DownloadItem[]>([]);
	loading = $state(false);
	isPaused = $state(false);
	diskFreeGB = $state(0);
	diskTotalGB = $state(0);
	
	totalSpeed = $derived(
		this.list.reduce((sum, item) => sum + (item.status === 'downloading' ? item.speedMBps : 0), 0)
	);
	
	activeCount = $derived(
		this.list.filter(item => item.status === 'downloading').length
	);
	
	totalEtaSeconds = $derived.by(() => {
		const activeItemsWithEta = this.list.filter(item => item.status === 'downloading' && item.etaSeconds !== null);
		if (activeItemsWithEta.length === 0) return null;
		return Math.max(...activeItemsWithEta.map(item => item.etaSeconds as number));
	});

	private intervalId: any = null;

	constructor() {
		// Initialize server-side safely (no-op on SSR)
		if (typeof window !== 'undefined') {
			this.startPolling();
		}
	}

	async update() {
		this.loading = true;
		try {
			const [sab, nzb] = await Promise.all([
				getSabQueue(),
				getNzbGroups()
			]);

			const normalizedList: DownloadItem[] = [];
			
			// 1. Process SABnzbd slots
			if (sab?.queue) {
				this.isPaused = sab.queue.paused;
				this.diskFreeGB = parseFloat(sab.queue.diskspace1) || 0;
				this.diskTotalGB = parseFloat(sab.queue.diskspace2) || 0;
				
				const slots = sab.queue.slots || [];
				for (const slot of slots) {
					// Parse sizes (e.g. "18.4 GB" or "450 MB")
					const sizeTotalVal = parseFloat(slot.size) || 0;
					const sizeRemainingVal = parseFloat(slot.sizeleft) || 0;
					
					// Parse speed
					const speedVal = parseFloat(sab.queue.speed) || 0;
					
					// Parse ETA (e.g. "0:14:12" to seconds)
					let etaSecs: number | null = null;
					if (slot.timeleft && slot.timeleft !== '0:00:00') {
						const parts = slot.timeleft.split(':').map(Number);
						if (parts.length === 3) {
							etaSecs = parts[0] * 3600 + parts[1] * 60 + parts[2];
						}
					}

					normalizedList.push({
						id: slot.nzo_id,
						name: slot.filename,
						source: 'sabnzbd',
						status: slot.status.toLowerCase() === 'downloading' 
							? 'downloading' 
							: (slot.status.toLowerCase() === 'paused' ? 'paused' : 'queued'),
						progressPercent: parseInt(slot.percentage) || 0,
						sizeTotal: sizeTotalVal,
						sizeRemaining: sizeRemainingVal,
						speedMBps: slot.status.toLowerCase() === 'downloading' ? speedVal : 0,
						etaSeconds: etaSecs
					});
				}
			}

			// 2. Process NZBGet slots
			if (nzb && Array.isArray(nzb)) {
				for (const group of nzb) {
					normalizedList.push({
						id: String(group.NZBID),
						name: group.NZBName,
						source: 'nzbget',
						status: group.Status.toLowerCase() === 'downloading'
							? 'downloading'
							: (group.Status.toLowerCase() === 'paused' ? 'paused' : 'queued'),
						progressPercent: group.PercentFinished || 0,
						sizeTotal: group.FileSizeMB / 1024,
						sizeRemaining: group.RemainingSizeMB / 1024,
						speedMBps: group.Status.toLowerCase() === 'downloading' ? (group.RemainingSizeMB > 0 ? 10 : 0) : 0, // estimate speed or static placeholder
						etaSeconds: null // estimate or calculate
					});
				}
			}

			this.list = normalizedList;
		} catch (e) {
			console.error('Failed to update downloads store:', e);
		} finally {
			this.loading = false;
		}
	}

	startPolling() {
		if (this.intervalId) return;
		this.update();
		this.intervalId = setInterval(() => this.update(), 3000);
	}

	stopPolling() {
		if (this.intervalId) {
			clearInterval(this.intervalId);
			this.intervalId = null;
		}
	}
}

export const downloadsStore = new DownloadsStore();
