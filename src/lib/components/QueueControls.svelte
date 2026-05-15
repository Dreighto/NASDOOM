<script lang="ts">
	import { Pause, Play } from 'lucide-svelte';

	let {
		activeSource = $bindable<'sabnzbd' | 'nzbget' | 'both'>('both'),
		onpauseAll,
		onresumeAll
	}: {
		activeSource?: 'sabnzbd' | 'nzbget' | 'both';
		onpauseAll?: () => void;
		onresumeAll?: () => void;
	} = $props();

	const sources: { id: 'sabnzbd' | 'nzbget' | 'both'; label: string }[] = [
		{ id: 'sabnzbd', label: 'SABnzbd' },
		{ id: 'nzbget', label: 'NZBGet' },
		{ id: 'both', label: 'Both' }
	];
</script>

<div class="controls">
	<div class="btn-group">
		<button class="ctrl-btn" onclick={() => onpauseAll?.()} aria-label="Pause all">
			<Pause size={18} color="var(--orange)" />
		</button>
		<button class="ctrl-btn" onclick={() => onresumeAll?.()} aria-label="Resume all">
			<Play size={18} color="var(--orange)" />
		</button>
	</div>
	<div class="pill-group">
		{#each sources as src}
			<button
				class="pill"
				class:active={activeSource === src.id}
				onclick={() => {
					activeSource = src.id;
				}}
			>
				{src.label}
			</button>
		{/each}
	</div>
</div>

<style>
	.controls {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.btn-group {
		display: flex;
		gap: 6px;
	}

	.ctrl-btn {
		width: 40px;
		height: 40px;
		background: var(--tile);
		border: 1px solid var(--border);
		border-radius: 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition: background 0.15s ease;
	}

	.ctrl-btn:hover {
		background: var(--muted);
	}

	.pill-group {
		display: flex;
		gap: 4px;
	}

	.pill {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		text-transform: uppercase;
		padding: 6px 12px;
		border-radius: 9999px;
		background: var(--tile);
		border: 1px solid var(--border);
		color: var(--subtle);
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.pill.active {
		background: var(--orange);
		border-color: var(--orange);
		color: #000;
		font-weight: 700;
	}

	.pill:hover:not(.active) {
		background: var(--muted);
		color: var(--text);
	}
</style>
