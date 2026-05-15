<script lang="ts">
	// TODO: wire to real disk data endpoint when available (endpoint TBD)

	interface Props {
		label: string;
		used: number;
		total: number;
		warnAt?: number;
	}

	let { label, used, total, warnAt = 0.85 }: Props = $props();

	const free = $derived(total - used);
	const fraction = $derived(total > 0 ? used / total : 0);
	const fillColor = $derived(fraction >= warnAt ? 'var(--amber)' : 'var(--blue)');

	function toGB(bytes: number): string {
		return (bytes / 1_073_741_824).toFixed(1);
	}
</script>

<div class="disk-gauge">
	<div class="header">
		<span class="label">{label}</span>
		<span class="free">{toGB(free)} GB free</span>
	</div>
	<div class="track">
		<div class="fill" style="width: {(fraction * 100).toFixed(2)}%; background: {fillColor};"></div>
	</div>
	<span class="caption">{toGB(free)} GB free of {toGB(total)} GB</span>
</div>

<style>
	.disk-gauge {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}

	.label {
		font-family: 'Space Mono', monospace;
		font-size: 0.75rem;
		text-transform: uppercase;
		color: var(--subtle);
	}

	.free {
		font-family: 'Space Mono', monospace;
		font-size: 0.75rem;
		color: var(--subtle);
	}

	.track {
		width: 100%;
		height: 6px;
		background: var(--muted);
		border-radius: 9999px;
		overflow: hidden;
	}

	.fill {
		height: 100%;
		border-radius: 9999px;
		transition: width 0.3s ease, background 0.3s ease;
	}

	.caption {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		color: var(--subtle);
	}
</style>
