<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import NavBar from '$lib/components/NavBar.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import SectionLabel from '$lib/components/SectionLabel.svelte';
	import DiskGauge from '$lib/components/DiskGauge.svelte';
	import ServiceControlCard from '$lib/components/ServiceControlCard.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import { serviceHealth, startHealthPolling, stopHealthPolling } from '$lib/stores/system';
	import { restartService, type RestartableService } from '$lib/api/restart';
	import type { ServiceName } from '$lib/stores/system';

	type ServiceDef = {
		service: ServiceName;
		port: number;
		url: string;
		restartable: boolean;
	};

	const services: ServiceDef[] = [
		{ service: 'sonarr', port: 8989, url: '/sonarr', restartable: true },
		{ service: 'radarr', port: 7878, url: '/radarr', restartable: true },
		{ service: 'sabnzbd', port: 8080, url: '/sabnzbd', restartable: true },
		{ service: 'plex', port: 32400, url: '/web', restartable: false },
		{ service: 'tautulli', port: 8181, url: '/tautulli', restartable: true }
	];

	onMount(() => {
		startHealthPolling();
	});

	onDestroy(() => {
		stopHealthPolling();
	});
</script>

<NavBar />

<main class="content">
	<PageHeader title="System" />

	<SectionLabel text="Disk Space" />
	<!-- TODO: wire to real disk endpoint when available -->
	<div class="disk-list">
		<DiskGauge label={"F:\\ DrivePool"} used={8_000_000_000_000} total={16_000_000_000_000} />
		<DiskGauge label={"D:\\ SSD"} used={400_000_000_000} total={512_000_000_000} />
	</div>

	<SectionLabel text="Services" />
	<div class="service-list">
		{#each services as svc (svc.service)}
			<ServiceControlCard
				service={svc.service}
				status={$serviceHealth[svc.service]}
				port={svc.port}
				url={svc.url}
				onrestart={svc.restartable ? () => restartService(svc.service as RestartableService) : undefined}
			/>
		{/each}
	</div>
</main>

<BottomNav />

<style>
	.content {
		padding-top: 48px;
		padding-bottom: calc(56px + env(safe-area-inset-bottom));
		padding-left: 16px;
		padding-right: 16px;
	}

	.disk-list {
		display: flex;
		flex-direction: column;
		gap: 16px;
		margin-bottom: 8px;
	}

	.service-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
</style>
