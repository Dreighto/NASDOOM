<script lang="ts">
	import StatusBadge from './StatusBadge.svelte';

	interface Props {
		title: string;
		completedAt?: string;
		size?: string;
		source: 'sabnzbd' | 'nzbget';
		status: string;
	}

	let { title, completedAt, size, source, status }: Props = $props();

	const sourceLabel = $derived(source === 'sabnzbd' ? 'SABnzbd' : 'NZBGet');
</script>

<div class="row">
	<div class="top">
		<span class="title">{title}</span>
		<span class="source-pill">{sourceLabel}</span>
		<StatusBadge {status} size="sm" />
	</div>
	{#if size || completedAt}
		<div class="meta">
			{#if size}<span>{size}</span>{/if}
			{#if completedAt}<span>{completedAt}</span>{/if}
		</div>
	{/if}
</div>

<style>
	.row {
		padding: 10px 12px;
		border-bottom: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.top {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.title {
		font-family: 'Rajdhani', sans-serif;
		color: var(--text);
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.source-pill {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		color: var(--subtle);
		background: var(--tile);
		border-radius: 9999px;
		padding: 2px 8px;
		white-space: nowrap;
		flex-shrink: 0;
	}

	.meta {
		display: flex;
		gap: 8px;
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		color: var(--subtle);
	}
</style>
