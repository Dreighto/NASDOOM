<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import NavBar from '$lib/components/NavBar.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import SectionLabel from '$lib/components/SectionLabel.svelte';
	import DownloadCard from '$lib/components/DownloadCard.svelte';
	import HistoryRow from '$lib/components/HistoryRow.svelte';
	import QueueControls from '$lib/components/QueueControls.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import { downloads, startPolling, stopPolling } from '$lib/stores/downloads.js';
	import { getHistory, pauseQueue, resumeQueue } from '$lib/api/sabnzbd.js';
	import type { SabHistoryItem } from '$lib/api/sabnzbd.js';

	type HistoryEntry = {
		id: string;
		title: string;
		completedAt: string;
		size: string;
		source: 'sabnzbd' | 'nzbget';
		status: string;
	};

	let activeSource = $state<'sabnzbd' | 'nzbget' | 'both'>('both');
	let history = $state<HistoryEntry[]>([]);

	const filteredQueue = $derived(
		activeSource === 'both'
			? $downloads
			: $downloads.filter((item) => item.source === activeSource)
	);

	function formatCompleted(ts: number): string {
		if (!ts) return '';
		return new Date(ts * 1000).toLocaleString(undefined, {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function mapSabHistory(items: SabHistoryItem[]): HistoryEntry[] {
		return items.map((item) => ({
			id: item.nzo_id,
			title: item.name || item.filename,
			completedAt: formatCompleted(item.completed),
			size: item.size,
			source: 'sabnzbd',
			status: item.status
		}));
	}

	async function loadHistory(): Promise<void> {
		try {
			const sabHist = await getHistory(20);
			history = mapSabHistory(sabHist.slots);
		} catch {
			history = [];
		}
	}

	async function handlePauseAll(): Promise<void> {
		try {
			await pauseQueue();
		} catch {
			// no-op if offline
		}
	}

	async function handleResumeAll(): Promise<void> {
		try {
			await resumeQueue();
		} catch {
			// no-op if offline
		}
	}

	onMount(() => {
		startPolling();
		void loadHistory();
	});

	onDestroy(() => {
		stopPolling();
	});
</script>

<NavBar />

<main class="content">
	<PageHeader title="Downloads" />

	<QueueControls
		bind:activeSource
		onpauseAll={handlePauseAll}
		onresumeAll={handleResumeAll}
	/>

	<SectionLabel text="Active Queue" count={filteredQueue.length} />
	<div class="queue-list">
		{#each filteredQueue as item (item.id)}
			<DownloadCard {item} />
		{:else}
			<p class="empty">No active downloads</p>
		{/each}
	</div>

	<SectionLabel text="History" />
	<div class="history-list">
		{#each history as entry (entry.id)}
			<HistoryRow
				title={entry.title}
				completedAt={entry.completedAt}
				size={entry.size}
				source={entry.source}
				status={entry.status}
			/>
		{:else}
			<p class="empty">No history</p>
		{/each}
	</div>
</main>

<BottomNav />

<style>
	.content {
		padding-top: 48px;
		padding-bottom: calc(56px + env(safe-area-inset-bottom));
		padding-left: 16px;
		padding-right: 16px;
	}

	.queue-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.history-list {
		background: var(--tile);
		border: 1px solid var(--border);
		border-radius: 8px;
		overflow: hidden;
	}

	.empty {
		font-family: 'Space Mono', monospace;
		font-size: 0.75rem;
		color: var(--subtle);
		padding: 16px 0;
		text-align: center;
	}
</style>
