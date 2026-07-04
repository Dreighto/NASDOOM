<script lang="ts">
	import { onMount } from 'svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import StatTile from '$lib/components/StatTile.svelte';
	import SectionLabel from '$lib/components/SectionLabel.svelte';
	import ServicePill from '$lib/components/ServicePill.svelte';
	import DownloadCard from '$lib/components/DownloadCard.svelte';
	import { downloads } from '$lib/stores/downloads.js';
	import { serviceHealth } from '$lib/stores/system.js';
	import type { ServiceName } from '$lib/stores/system.js';
	import { getActiveSessions } from '$lib/api/plex.js';
	import { getQueue } from '$lib/api/sabnzbd.js';

	const services: ServiceName[] = ['sonarr', 'radarr', 'sabnzbd', 'plex', 'tautulli'];

	let activeStreams = $state(0);
	let freeSpace = $state('--');

	onMount(async () => {
		try {
			const sessions = await getActiveSessions();
			activeStreams = sessions.length;
		} catch {
			activeStreams = 0;
		}

		try {
			const queue = await getQueue();
			const gb = queue.diskspace1;
			freeSpace = gb !== undefined ? gb.toFixed(1) + ' GB' : '--';
		} catch {
			freeSpace = '--';
		}
	});
</script>

<div class="content">
	<PageHeader title="Home" />

	<div class="stat-row">
		<StatTile label="Active Downloads" value={$downloads.length} />
		<StatTile label="Free Space" value={freeSpace} />
		<StatTile label="Active Streams" value={activeStreams} />
	</div>

	<SectionLabel text="Services" />
	<div class="pill-row">
		{#each services as service (service)}
			<ServicePill {service} status={$serviceHealth[service]} />
		{/each}
	</div>

	<SectionLabel text="Active Downloads" count={$downloads.length} />
	<div class="download-list">
		{#each $downloads.slice(0, 10) as item (item.id)}
			<DownloadCard {item} />
		{/each}
	</div>
</div>

<style>
	.content {
		padding-left: 16px;
		padding-right: 16px;
	}

	.stat-row {
		display: flex;
		gap: 8px;
		margin-top: 8px;
	}

	.pill-row {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		padding-bottom: 4px;
	}

	.download-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
</style>
