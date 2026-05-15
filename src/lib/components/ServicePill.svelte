<script lang="ts">
	import type { ServiceName, HealthStatus } from '$lib/stores/system.js';

	interface Props {
		service: ServiceName;
		status: HealthStatus;
	}

	let { service, status }: Props = $props();

	const dotColor: Record<HealthStatus, string> = {
		online: '#00ff88',
		offline: 'var(--pink)',
		unknown: 'var(--subtle)'
	};
</script>

<div class="pill">
	<span class="dot" style="background: {dotColor[status]}"></span>
	<span class="label">{service.charAt(0).toUpperCase() + service.slice(1)}</span>
</div>

<style>
	.pill {
		display: flex;
		align-items: center;
		gap: 6px;
		background: var(--tile);
		border-radius: 9999px;
		padding: 6px 12px;
	}

	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.label {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
	}
</style>
