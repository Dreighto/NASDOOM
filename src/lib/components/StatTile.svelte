<script lang="ts">
	interface Props {
		label: string;
		value: string | number;
		accent?: string;
		icon?: string;
	}

	let { label, value, accent = 'var(--orange)', icon }: Props = $props();
</script>

<div class="stat-tile">
	<span class="label">{label}</span>
	<div class="value-row">
		{#if icon}
			<span class="icon">{icon}</span>
		{/if}
		<span class="value" style="color: {accent}">{value}</span>
	</div>
</div>

<style>
	.stat-tile {
		background: var(--tile);
		border: 1px solid var(--border);
		padding: 8px 12px;
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.label {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--subtle);
	}

	.value-row {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.icon {
		font-size: 1.25rem;
		line-height: 1;
	}

	.value {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 700;
		font-size: 1.5rem;
		line-height: 1;
	}
</style>
