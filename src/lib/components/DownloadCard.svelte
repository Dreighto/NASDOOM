<script lang="ts">
	import type { CombinedQueueItem } from '$lib/stores/downloads.js';
	import StatusBadge from '$lib/components/StatusBadge.svelte';

	interface Props {
		item: CombinedQueueItem;
	}

	let { item }: Props = $props();

	function formatBytes(bytes: number): string {
		if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + ' GB';
		if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
		if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
		return bytes + ' B';
	}

	const sizeLeft = $derived(formatBytes(item.sizeleft));
	const speed = $derived(item.speed > 0 ? formatBytes(item.speed) + '/s' : null);
	const percentage = $derived(item.progress * 100);
</script>

<div class="card">
	<div class="top-row">
		<span class="name">{item.name}</span>
		<span class="source-pill">SAB</span>
	</div>
	<div class="progress-track">
		<div class="progress-fill" style="width: {percentage}%;"></div>
	</div>
	<div class="bottom-row">
		<span class="meta">{sizeLeft}{speed ? ` • ${speed}` : ''}</span>
		<StatusBadge status={item.status} size="sm" />
	</div>
</div>

<style>
	.card {
		background: var(--tile);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 12px;
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.top-row {
		display: flex;
		align-items: center;
	}

	.name {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		flex: 1;
	}

	.source-pill {
		font-family: 'Space Mono', monospace;
		font-size: 0.6rem;
		text-transform: uppercase;
		background: var(--blue);
		color: #fff;
		padding: 2px 6px;
		border-radius: 4px;
		margin-left: 8px;
		flex-shrink: 0;
	}

	.progress-track {
		background: var(--muted);
		height: 4px;
		border-radius: 9999px;
		overflow: hidden;
	}

	.progress-fill {
		background: var(--blue);
		height: 100%;
		border-radius: 9999px;
		transition: width 0.3s ease;
	}

	.bottom-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.meta {
		font-family: 'Space Mono', monospace;
		font-size: 0.7rem;
		color: var(--subtle);
	}
</style>
