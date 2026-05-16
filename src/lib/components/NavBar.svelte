<script lang="ts">
	import { serviceHealth } from '$lib/stores/system.js';

	const services = ['sonarr', 'radarr', 'sabnzbd', 'plex', 'tautulli'] as const;

	const statusColor = {
		online: '#00ff88',
		offline: 'var(--pink)',
		unknown: 'var(--subtle)'
	};
</script>

<nav class="navbar">
	<span class="wordmark">NASDOOM</span>
	<div class="pips">
		{#each services as service}
			<span
				class="pip"
				style="background: {statusColor[$serviceHealth[service]]}"
				title={service}
			></span>
		{/each}
	</div>
</nav>

<style>
	.navbar {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 50;
		height: calc(48px + env(safe-area-inset-top));
		padding-top: env(safe-area-inset-top);
		background: var(--nav);
		border-bottom: 1px solid var(--border);
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-left: 16px;
		padding-right: 16px;
	}

	.wordmark {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
		font-size: 1.25rem;
		color: var(--orange);
	}

	.pips {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.pip {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}
</style>
