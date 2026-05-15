<script lang="ts">
	type Status = 'Downloading' | 'Paused' | 'Completed' | 'Failed' | 'Queued';

	interface Props {
		status: string;
		size?: 'sm' | 'md';
	}

	let { status, size = 'sm' }: Props = $props();

	const colorMap: Record<string, string> = {
		Downloading: 'var(--blue)',
		Paused: 'var(--amber)',
		Completed: '#00ff88',
		Failed: 'var(--pink)',
		Queued: 'var(--subtle)'
	};

	const color = $derived(colorMap[status] ?? 'var(--muted)');
</script>

<span
	class="badge {size}"
	style="color: {color}; background-color: color-mix(in srgb, {color} 15%, transparent);"
>
	{status}
</span>

<style>
	.badge {
		font-family: 'Space Mono', monospace;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		border-radius: 9999px;
		display: inline-block;
		white-space: nowrap;
	}

	.sm {
		font-size: 0.65rem;
		padding: 2px 8px;
	}

	.md {
		font-size: 0.75rem;
		padding: 4px 10px;
	}
</style>
