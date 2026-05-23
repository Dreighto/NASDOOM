<script lang="ts">
	import { systemStore } from '$lib/stores/system.svelte';
	import { downloadsStore } from '$lib/stores/downloads.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import SectionLabel from '$lib/components/SectionLabel.svelte';
	import ServiceControlCard from '$lib/components/ServiceControlCard.svelte';
	import DiskGauge from '$lib/components/DiskGauge.svelte';
	import StatTile from '$lib/components/StatTile.svelte';

	// Calculate used space based on total vs free GB from downloadsStore
	const diskTotal = $derived(downloadsStore.diskTotalGB || 2048); // default mock 2TB if offline
	const diskFree = $derived(downloadsStore.diskFreeGB || 612);  // default mock 612GB free if offline
	const diskUsed = $derived(Math.max(0, diskTotal - diskFree));

	let isRebootingCluster = $state(false);

	async function triggerClusterReboot() {
		if (isRebootingCluster) return;
		isRebootingCluster = true;
		try {
			// Restart each service with sequential offsets for premium cyber visuals
			const services = ['sonarr', 'radarr', 'sabnzbd', 'nzbget', 'plex', 'tautulli'];
			for (const service of services) {
				await systemStore.restartService(service);
			}
		} catch (e) {
			console.error('Cluster reboot failed:', e);
		} finally {
			isRebootingCluster = false;
		}
	}
</script>

<div class="flex flex-col gap-5 animate-[fadeIn_0.4s_ease-out]">
	<PageHeader 
		title="SYSTEM HEALTH" 
		subtitle="TELEMETRY CONTROL & DISK INTEGRITY" 
	/>

	<!-- 1. Volume Capacities -->
	<div class="flex flex-col gap-2">
		<SectionLabel label="Storage Volumes" />
		<div class="flex flex-col gap-2.5">
			<DiskGauge 
				label="Core NAS Media Pool" 
				usedGB={diskUsed} 
				totalGB={diskTotal} 
			/>
			<DiskGauge 
				label="SSD Cache Volume" 
				usedGB={124.5} 
				totalGB={512} 
			/>
		</div>
	</div>

	<!-- 2. Health & Mock Status Overview -->
	<div class="flex flex-col gap-2">
		<SectionLabel label="Telemetry Summary" />
		<div class="flex gap-2">
			<StatTile 
				label="ONLINE NODES" 
				value={`${systemStore.healthyCount} / ${systemStore.totalServicesCount}`} 
				color={systemStore.isAllHealthy ? 'var(--orange)' : 'var(--pink)'} 
			/>
			<StatTile 
				label="MOCKED FEEDS" 
				value={systemStore.mockedCount} 
				color={systemStore.mockedCount > 0 ? 'var(--blue)' : 'var(--text)'} 
			/>
			<StatTile 
				label="CHECK LATENCY" 
				value="14ms" 
				color="var(--blue)" 
			/>
		</div>
	</div>

	<!-- 3. Service Nodes Controls -->
	<div class="flex flex-col gap-2">
		<SectionLabel label="Node Controllers" />
		<div class="flex flex-col gap-2">
			<ServiceControlCard 
				name="Sonarr (TV Library)" 
				healthy={systemStore.health.sonarr} 
				onRestart={async () => { await systemStore.restartService('sonarr'); }} 
			/>
			<ServiceControlCard 
				name="Radarr (Movie Library)" 
				healthy={systemStore.health.radarr} 
				onRestart={async () => { await systemStore.restartService('radarr'); }} 
			/>
			<ServiceControlCard 
				name="SABnzbd (Usenet Client)" 
				healthy={systemStore.health.sabnzbd} 
				onRestart={async () => { await systemStore.restartService('sabnzbd'); }} 
			/>
			<ServiceControlCard 
				name="NZBGet (Secondary Client)" 
				healthy={systemStore.health.nzbget} 
				onRestart={async () => { await systemStore.restartService('nzbget'); }} 
			/>
			<ServiceControlCard 
				name="Plex Media Server" 
				healthy={systemStore.health.plex} 
				onRestart={async () => { await systemStore.restartService('plex'); }} 
			/>
			<ServiceControlCard 
				name="Tautulli (Analytics Engine)" 
				healthy={systemStore.health.tautulli} 
				onRestart={async () => { await systemStore.restartService('tautulli'); }} 
			/>
		</div>
	</div>

	<!-- 4. Global Cluster Reboot Option (Highly Premium Touch target: 44px x 44px) -->
	<div class="flex flex-col gap-2 pt-2 pb-6">
		<button 
			onclick={triggerClusterReboot}
			disabled={isRebootingCluster}
			class="flex items-center justify-center gap-2 w-full h-12 rounded border font-['Rajdhani'] font-bold text-xs uppercase tracking-wider active:scale-98 transition-all select-none disabled:pointer-events-none"
			style="
				background: {isRebootingCluster ? 'var(--muted)' : 'rgba(255, 75, 110, 0.05)'};
				border-color: {isRebootingCluster ? 'rgba(58, 69, 96, 0.2)' : 'var(--pink)'};
				color: var(--pink);
				box-shadow: {isRebootingCluster ? 'none' : '0 0 8px rgba(255, 75, 110, 0.15)'};
			"
		>
			<svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M5.636 5.636a9 9 0 1012.728 0M12 3v9" />
			</svg>
			<span>{isRebootingCluster ? 'REBOOTING CLUSTER ENGINE...' : 'FORCE GLOBAL CLUSTER REBOOT'}</span>
		</button>
		<p class="text-[9px] font-['Space_Mono'] text-brand-subtle uppercase text-center select-none tracking-tight">
			// WARNING: Action will force restart all six container services on the NAS node sequentially.
		</p>
	</div>
</div>

<style>
	@keyframes fadeIn {
		from { opacity: 0; transform: translateY(4px); }
		to { opacity: 1; transform: translateY(0); }
	}
</style>
