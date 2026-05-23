<script lang="ts">
	import { onMount } from 'svelte';
	import { downloadsStore } from '$lib/stores/downloads.svelte';
	import { getHistory as getSabHistory, pauseQueue as pauseSab, resumeQueue as resumeSab } from '$lib/api/sabnzbd';
	import { getHistory as getNzbHistory, pauseDownload as pauseNzb, resumeDownload as resumeNzb } from '$lib/api/nzbget';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import SectionLabel from '$lib/components/SectionLabel.svelte';
	import QueueControls from '$lib/components/QueueControls.svelte';
	import DownloadCard from '$lib/components/DownloadCard.svelte';
	import HistoryRow from '$lib/components/HistoryRow.svelte';
	import LoadingSpinner from '$lib/components/LoadingSpinner.svelte';

	interface UnifiedHistoryItem {
		id: string;
		name: string;
		completedAt: Date;
		sizeGB: number;
		source: 'sabnzbd' | 'nzbget';
	}

	let currentSource = $state<'sabnzbd' | 'nzbget' | 'all'>('all');
	let historyItems = $state<UnifiedHistoryItem[]>([]);
	let loadingHistory = $state(true);

	// Filter active list by the selected source
	const filteredActiveList = $derived.by(() => {
		if (currentSource === 'all') {
			return downloadsStore.list;
		}
		return downloadsStore.list.filter(item => item.source === currentSource);
	});

	// Filter history list by the selected source
	const filteredHistoryList = $derived.by(() => {
		if (currentSource === 'all') {
			return historyItems;
		}
		return historyItems.filter(item => item.source === currentSource);
	});

	// Load completed history
	async function loadHistory() {
		loadingHistory = true;
		try {
			const [sabRes, nzbRes] = await Promise.all([
				getSabHistory(),
				getNzbHistory()
			]);

			const combined: UnifiedHistoryItem[] = [];

			if (sabRes?.history?.slots) {
				for (const slot of sabRes.history.slots) {
					combined.push({
						id: slot.nzo_id,
						name: slot.name,
						completedAt: new Date(slot.completed * 1000),
						sizeGB: parseFloat(slot.size) || 0,
						source: 'sabnzbd'
					});
				}
			}

			if (nzbRes && Array.isArray(nzbRes)) {
				// We map NZBGet history, generating slight incremental time offsets for mock visual distinction if needed
				const baseTime = Date.now();
				nzbRes.forEach((item, index) => {
					combined.push({
						id: String(item.ID),
						name: item.Name,
						completedAt: new Date(baseTime - index * 3600000), // 1 hour steps
						sizeGB: item.FileSizeMB / 1024,
						source: 'nzbget'
					});
				});
			}

			// Sort by completed time descending
			combined.sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime());
			historyItems = combined;
		} catch (e) {
			console.error('Failed to load combined download history:', e);
		} finally {
			loadingHistory = false;
		}
	}

	// Trigger Master Pausing across clients
	async function handlePause() {
		if (currentSource === 'all' || currentSource === 'sabnzbd') {
			await pauseSab();
		}
		if (currentSource === 'all' || currentSource === 'nzbget') {
			await pauseNzb();
		}
		// Refresh store state immediately
		await downloadsStore.update();
	}

	// Trigger Master Resuming across clients
	async function handleResume() {
		if (currentSource === 'all' || currentSource === 'sabnzbd') {
			await resumeSab();
		}
		if (currentSource === 'all' || currentSource === 'nzbget') {
			await resumeNzb();
		}
		// Refresh store state immediately
		await downloadsStore.update();
	}

	onMount(() => {
		loadHistory();
		// Poll history updates every 10 seconds
		const interval = setInterval(loadHistory, 10000);
		return () => clearInterval(interval);
	});
</script>

<div class="flex flex-col gap-5 animate-[fadeIn_0.4s_ease-out]">
	<PageHeader 
		title="DOWNLOAD CENTER" 
		subtitle="MANAGE MASTER QUEUE & HISTORICAL LOGS" 
	/>

	<QueueControls 
		source={currentSource} 
		onSourceChange={(src) => { currentSource = src; }}
		onPause={handlePause}
		onResume={handleResume}
	/>

	<!-- 2. Active Queue -->
	<div class="flex flex-col gap-2">
		<SectionLabel label="Active downloads" count={filteredActiveList.length || undefined} />
		
		{#if downloadsStore.loading && filteredActiveList.length === 0}
			<div class="flex items-center justify-center p-8 border border-white/5 bg-surface rounded-lg">
				<LoadingSpinner size={24} />
			</div>
		{:else if filteredActiveList.length > 0}
			<div class="flex flex-col gap-2.5">
				{#each filteredActiveList as item (item.id)}
					<DownloadCard {item} />
				{/each}
			</div>
		{:else}
			<div class="flex items-center justify-center p-8 border border-brand-orange/5 bg-tile rounded-lg font-['Space_Mono'] text-[10px] text-brand-subtle uppercase">
				// NO ACTIVE DOWNLOAD QUEUES DETECTED
			</div>
		{/if}
	</div>

	<!-- 3. Completed History -->
	<div class="flex flex-col gap-2">
		<SectionLabel label="Historical records" count={filteredHistoryList.length || undefined} />

		{#if loadingHistory && filteredHistoryList.length === 0}
			<div class="flex items-center justify-center p-8 border border-white/5 bg-surface rounded-lg">
				<LoadingSpinner size={24} />
			</div>
		{:else if filteredHistoryList.length > 0}
			<div class="flex flex-col border border-white/5 rounded-lg bg-surface/40 px-3 py-1">
				{#each filteredHistoryList as item (item.id + item.source)}
					<HistoryRow 
						name={item.name}
						completedAt={item.completedAt}
						sizeGB={item.sizeGB}
						source={item.source}
					/>
				{/each}
			</div>
		{:else}
			<div class="flex items-center justify-center p-8 border border-brand-orange/5 bg-tile rounded-lg font-['Space_Mono'] text-[10px] text-brand-subtle uppercase">
				// NO COMPLETED RECORDS FOUND
			</div>
		{/if}
	</div>
</div>

<style>
	@keyframes fadeIn {
		from { opacity: 0; transform: translateY(4px); }
		to { opacity: 1; transform: translateY(0); }
	}
</style>
