<script lang="ts">
	import { systemStore } from '$lib/stores/system.svelte';
	import { page } from '$app/stores';

	let { title = '' } = $props();

	// Derived title from pathname if not explicitly passed
	const displayTitle = $derived.by(() => {
		if (title) return title;
		const path = $page.url.pathname;
		if (path === '/') return 'NASDOOM';
		
		// Remove leading slash and capitalize
		const segment = path.split('/')[1];
		if (!segment) return 'NASDOOM';
		return segment.charAt(0).toUpperCase() + segment.slice(1);
	});

	// Services to display as status dots in the header
	const services = [
		{ id: 'sonarr', label: 'SR' },
		{ id: 'radarr', label: 'RR' },
		{ id: 'sabnzbd', label: 'SAB' },
		{ id: 'nzbget', label: 'NZB' },
		{ id: 'plex', label: 'PLX' },
		{ id: 'tautulli', label: 'TAU' }
	];
</script>

<header 
	class="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 border-b transition-all duration-300 select-none"
	style="
		height: calc(3.5rem + env(safe-area-inset-top));
		padding-top: env(safe-area-inset-top);
		background: rgba(13, 16, 24, 0.85);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border-color: var(--border);
	"
>
	<!-- Left Brand / Title Section -->
	<div class="flex items-center gap-2">
		<div class="relative flex items-center justify-center w-5 h-5 rounded border border-brand-orange/30 bg-black/40">
			<div 
				class="w-1.5 h-1.5 rounded-full bg-brand-orange shadow-[0_0_8px_var(--orange)] animate-pulse"
			></div>
		</div>
		<h1 class="text-lg font-bold tracking-wider font-['Rajdhani'] uppercase text-brand-text">
			{displayTitle}
		</h1>
	</div>

	<!-- Right Status Indicators Section -->
	<div class="flex items-center gap-1.5 font-['Space_Mono'] text-[9px] tracking-tight">
		{#each services as svc}
			{@const healthy = systemStore.health[svc.id as keyof typeof systemStore.health]}
			{@const isMocked = systemStore.mocks[svc.id as keyof typeof systemStore.mocks]}
			<div 
				class="flex items-center gap-1 px-1.5 py-0.5 rounded border transition-all duration-300 bg-[#111520]/60"
				style="
					border-color: {healthy ? 'rgba(255, 107, 53, 0.15)' : 'rgba(255, 45, 122, 0.15)'};
				"
				title="{svc.id.toUpperCase()}: {healthy ? (isMocked ? 'MOCKED' : 'ONLINE') : 'OFFLINE'}"
			>
				<span class="text-slate-400 font-bold leading-none">{svc.label}</span>
				<span 
					class="w-1.5 h-1.5 rounded-full transition-all duration-300"
					class:animate-ping={!healthy}
					style="
						background: {healthy ? (isMocked ? 'var(--blue)' : 'var(--orange)') : 'var(--pink)'};
						box-shadow: 0 0 6px {healthy ? (isMocked ? 'var(--blue)' : 'var(--orange)') : 'var(--pink)'};
					"
				></span>
			</div>
		{/each}
	</div>
</header>
