<script lang="ts">
	import type { ServiceName } from '$lib/stores/system';

	interface Props {
		service: ServiceName;
		status: 'online' | 'offline' | 'unknown';
		port: number;
		url: string;
		onrestart?: () => void;
	}

	let { service, status, port, url, onrestart }: Props = $props();

	let showToast = $state(false);
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	const dotColor = $derived(
		status === 'online' ? '#00ff88' : status === 'offline' ? 'var(--pink)' : 'var(--subtle)'
	);

	const serviceLabel = $derived(
		service === 'sabnzbd'
			? 'SABnzbd'
			: service.charAt(0).toUpperCase() + service.slice(1)
	);

	function handleRestart() {
		const confirmed = confirm(`Restart ${serviceLabel}?`);
		if (!confirmed) return;
		onrestart?.();
		if (toastTimer) clearTimeout(toastTimer);
		showToast = true;
		toastTimer = setTimeout(() => {
			showToast = false;
		}, 2500);
	}
</script>

<div class="card">
	<div class="left">
		<span class="dot" style="background: {dotColor};" aria-label="Status: {status}"></span>
		<div class="info">
			<span class="name">{serviceLabel}</span>
			<span class="port">:{port}</span>
		</div>
	</div>
	<button class="restart-btn" onclick={handleRestart} aria-label="Restart {serviceLabel}">
		Restart
	</button>
</div>

{#if showToast}
	<div class="toast" role="status" aria-live="polite">Not implemented</div>
{/if}

<style>
	.card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: var(--tile);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 14px 16px;
	}

	.left {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.dot {
		width: 8px;
		height: 8px;
		border-radius: 9999px;
		flex-shrink: 0;
	}

	.info {
		display: flex;
		align-items: baseline;
		gap: 6px;
	}

	.name {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 700;
		font-size: 1rem;
		color: var(--text);
	}

	.port {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		color: var(--subtle);
	}

	.restart-btn {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
		font-size: 0.85rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--amber);
		background: transparent;
		border: 1px solid var(--amber);
		border-radius: 6px;
		padding: 6px 14px;
		cursor: pointer;
		transition: background 0.15s ease;
	}

	.restart-btn:hover {
		background: color-mix(in srgb, var(--amber) 12%, transparent);
	}

	.toast {
		position: fixed;
		bottom: 80px;
		left: 50%;
		transform: translateX(-50%);
		background: var(--muted);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 8px 16px;
		font-family: 'Space Mono', monospace;
		font-size: 0.75rem;
		color: var(--text);
		z-index: 999;
		pointer-events: none;
	}
</style>
