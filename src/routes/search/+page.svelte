<script lang="ts">
	import { onMount } from 'svelte';
	import { lookupSeries, getQualityProfiles as getSonarrProfiles, addSeries, type SonarrSeries, type QualityProfile } from '$lib/api/sonarr';
	import { lookupMovie, getQualityProfiles as getRadarrProfiles, addMovie, type RadarrMovie, type RadarrQualityProfile } from '$lib/api/radarr';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import SearchInput from '$lib/components/SearchInput.svelte';
	import MediaCard from '$lib/components/MediaCard.svelte';
	import QualityProfileSelector from '$lib/components/QualityProfileSelector.svelte';
	import LoadingSpinner from '$lib/components/LoadingSpinner.svelte';

	// Component Reactive States
	let type = $state<'movie' | 'show'>('movie');
	let query = $state('');
	let loading = $state(false);
	let results = $state<any[]>([]);

	// Profiles list
	let profiles = $state<Array<{ id: number; name: string }>>([]);
	let selectedProfileId = $state<number>(0);

	// Drawer Modal States
	let activeMedia = $state<any | null>(null);
	let drawerOpen = $state(false);
	let addLoading = $state(false);
	let addFeedback = $state<{ status: 'success' | 'error'; msg: string } | null>(null);

	// Load Quality Profiles based on active service
	async function loadQualityProfiles() {
		try {
			if (type === 'movie') {
				const res = await getRadarrProfiles();
				profiles = res.map(p => ({ id: p.id, name: p.name }));
			} else {
				const res = await getSonarrProfiles();
				profiles = res.map(p => ({ id: p.id, name: p.name }));
			}
			if (profiles.length > 0) {
				selectedProfileId = profiles[0].id;
			}
		} catch (e) {
			console.error('Failed to load quality profiles:', e);
		}
	}

	// Trigger Lookup
	async function handleSearch(searchQuery: string) {
		query = searchQuery;
		if (!query.trim()) return;

		loading = true;
		results = [];
		try {
			if (type === 'movie') {
				results = await lookupMovie(query);
			} else {
				results = await lookupSeries(query);
			}
		} catch (e) {
			console.error('Search failed:', e);
		} finally {
			loading = false;
		}
	}

	// Watch for type change to reload profiles and re-trigger search if query exists
	function handleTypeToggle(newType: 'movie' | 'show') {
		if (type === newType) return;
		type = newType;
		results = [];
		loadQualityProfiles();
		if (query) {
			handleSearch(query);
		}
	}

	// Card clicked -> Open bottom sheet
	function openAddSheet(media: any) {
		activeMedia = media;
		addFeedback = null;
		drawerOpen = true;
	}

	function closeAddSheet() {
		drawerOpen = false;
		// delay cleanup for smooth transition
		setTimeout(() => {
			if (!drawerOpen) {
				activeMedia = null;
				addFeedback = null;
			}
		}, 300);
	}

	// Add media to RADARR or SONARR
	async function triggerMediaAddition() {
		if (!activeMedia) return;
		addLoading = true;
		addFeedback = null;

		try {
			let success = false;
			if (type === 'movie') {
				const moviePayload: Partial<RadarrMovie> = {
					title: activeMedia.title,
					year: activeMedia.year,
					qualityProfileId: selectedProfileId,
					titleSlug: activeMedia.titleSlug,
					images: activeMedia.images,
					tmdbId: activeMedia.tmdbId,
					monitored: true,
					addOptions: { searchForMovie: true }
				} as any;

				const res = await addMovie(moviePayload);
				success = res !== null && res.id !== undefined;
			} else {
				const seriesPayload: Partial<SonarrSeries> = {
					title: activeMedia.title,
					year: activeMedia.year,
					qualityProfileId: selectedProfileId,
					titleSlug: activeMedia.titleSlug,
					images: activeMedia.images,
					tvdbId: activeMedia.tvdbId,
					monitored: true,
					addOptions: { searchForMissingEpisodes: true }
				} as any;

				const res = await addSeries(seriesPayload);
				success = res !== null && res.id !== undefined;
			}

			if (success) {
				addFeedback = { status: 'success', msg: `ADDED TO LIBRARY VAULT!` };
				// Refresh search list or close sheet
				setTimeout(() => {
					closeAddSheet();
					if (query) handleSearch(query);
				}, 1500);
			} else {
				addFeedback = { status: 'error', msg: 'SERVICE REJECTED REQUEST. CHECK LOGS.' };
			}
		} catch (e) {
			console.error('Failed to add media:', e);
			addFeedback = { status: 'error', msg: 'CONNECTION ERROR forwarding REQUEST' };
		} finally {
			addLoading = false;
		}
	}

	// Dynamic dual-source poster URL resolution helper
	function resolvePoster(images: any[]) {
		const posterObj = images?.find((img: any) => img.coverType === 'poster');
		if (!posterObj) return '';
		const url = posterObj.url || '';
		const remoteUrl = posterObj.remoteUrl || '';
		return url.toLowerCase().includes('mediacoverproxy') ? (remoteUrl || url) : (url || remoteUrl);
	}

	onMount(() => {
		loadQualityProfiles();
	});
</script>

<div class="flex flex-col gap-4 animate-[fadeIn_0.3s_ease-out]">
	<!-- Page Header -->
	<PageHeader 
		title="SEARCH & ADD" 
		subtitle="SCAN WEB INDEX FOR NEW MEDIA RELEASES" 
	/>

	<!-- 1. Type Switch Tabs -->
	<div class="grid grid-cols-2 gap-1 bg-[#080a0d]/60 border border-white/5 rounded p-0.5 font-['Rajdhani'] font-bold text-xs uppercase text-slate-400 select-none">
		<button 
			onclick={() => handleTypeToggle('movie')}
			class="py-2.5 rounded transition-all select-none text-center"
			style="
				background: {type === 'movie' ? 'var(--tile)' : 'transparent'};
				color: {type === 'movie' ? 'var(--orange)' : 'var(--subtle)'};
				border: {type === 'movie' ? '1px solid var(--border)' : '1px solid transparent'};
			"
		>
			RADARR MOVIES
		</button>
		<button 
			onclick={() => handleTypeToggle('show')}
			class="py-2.5 rounded transition-all select-none text-center"
			style="
				background: {type === 'show' ? 'var(--tile)' : 'transparent'};
				color: {type === 'show' ? 'var(--orange)' : 'var(--subtle)'};
				border: {type === 'show' ? '1px solid var(--border)' : '1px solid transparent'};
			"
		>
			SONARR TV SHOWS
		</button>
	</div>

	<!-- 2. Search Input -->
	<SearchInput 
		placeholder={type === 'movie' ? "LOOKUP MOVIE TITLE..." : "LOOKUP TV SHOW TITLE..."}
		{loading}
		onSubmit={handleSearch}
	/>

	<!-- 3. Grid Results -->
	{#if loading}
		<div class="flex flex-col items-center justify-center py-20">
			<LoadingSpinner size={32} />
			<span class="text-xs font-['Space_Mono'] text-brand-subtle uppercase mt-2 animate-pulse">// ACCESSING ARCHIVE INDEX...</span>
		</div>
	{:else if results.length > 0}
		<div class="grid grid-cols-2 gap-3.5 mt-2">
			{#each results as item (item.id || item.tvdbId || item.tmdbId || item.title)}
				<!-- Find Poster URL -->
				{@const poster = resolvePoster(item.images)}
				<MediaCard 
					title={item.title}
					year={item.year}
					posterUrl={poster}
					type={type}
					onTap={() => openAddSheet(item)}
				/>
			{/each}
		</div>
	{:else if query}
		<div class="flex flex-col items-center justify-center py-16 border border-dashed border-white/5 rounded-lg bg-surface/20 select-none text-center">
			<svg viewBox="0 0 24 24" class="w-10 h-10 text-brand-subtle mb-2 opacity-30" stroke="currentColor" fill="none" stroke-width="1.5">
				<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
			</svg>
			<span class="text-xs font-['Space_Mono'] font-bold text-brand-subtle uppercase">
				No results indexed for "{query}"
			</span>
		</div>
	{/if}

	<!-- 4. BOTTOM CONFIRMATION SHEET DRAWER -->
	{#if activeMedia}
		{@const poster = resolvePoster(activeMedia.images)}
		<!-- Backdrop -->
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div 
			onclick={closeAddSheet}
			class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 transition-opacity duration-300"
			class:opacity-100={drawerOpen}
			class:opacity-0={!drawerOpen}
			class:pointer-events-auto={drawerOpen}
			class:pointer-events-none={!drawerOpen}
		></div>

		<!-- Slide up Drawer container -->
		<div 
			class="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[#111520] border-t border-white/10 rounded-t-xl z-50 p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.5)] transition-transform duration-300 transform select-none"
			style="
				padding-bottom: calc(1.5rem + env(safe-area-inset-bottom));
				transform: {drawerOpen ? 'translateY(0)' : 'translateY(100%)'};
			"
		>
			<!-- Pull line -->
			<div class="w-10 h-1.5 bg-white/10 rounded-full mx-auto mb-4"></div>

			<!-- Media Profile Row -->
			<div class="flex items-center gap-4 mb-5 pb-4 border-b border-white/5">
				<!-- Poster -->
				<div class="w-16 aspect-[2/3] bg-black/40 rounded overflow-hidden border border-white/5">
					{#if poster}
						<img src={poster} alt="" class="w-full h-full object-cover" referrerpolicy="no-referrer" />
					{/if}
				</div>
				<!-- Details -->
				<div class="flex-1 min-w-0">
					<span class="text-[8px] font-bold font-['Space_Mono'] text-brand-orange uppercase bg-brand-orange/5 border border-brand-orange/15 px-1 py-0.2 rounded">
						{type}
					</span>
					<h3 class="text-sm font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-text truncate leading-tight mt-1">
						{activeMedia.title}
					</h3>
					<p class="text-[10px] font-bold font-['Space_Mono'] text-brand-subtle mt-1 uppercase">
						YEAR: {activeMedia.year || 'UNKNOWN'} • SEASONS: {activeMedia.seasons?.length || 1}
					</p>
				</div>
			</div>

			<!-- Form parameters -->
			{#if addFeedback}
				<div 
					class="p-4 rounded border text-center font-['Rajdhani'] font-bold text-xs uppercase tracking-wider mb-5 animate-pulse"
					style="
						background: {addFeedback.status === 'success' ? 'rgba(61,143,255,0.08)' : 'rgba(255,45,122,0.08)'};
						border-color: {addFeedback.status === 'success' ? 'var(--blue)' : 'var(--pink)'};
						color: {addFeedback.status === 'success' ? 'var(--blue)' : 'var(--pink)'};
					"
				>
					{addFeedback.msg}
				</div>
			{:else}
				<div class="flex flex-col gap-4 mb-6">
					<QualityProfileSelector 
						{profiles} 
						selected={selectedProfileId} 
						onChange={(id) => selectedProfileId = id} 
					/>
				</div>
			{/if}

			<!-- Actions -->
			<div class="grid grid-cols-2 gap-3.5">
				<button 
					onclick={closeAddSheet}
					disabled={addLoading}
					class="h-11 rounded border border-white/10 hover:bg-white/5 text-slate-400 font-['Rajdhani'] font-bold text-xs uppercase tracking-wider active:scale-95 transition-all disabled:opacity-30 select-none"
				>
					CANCEL
				</button>
				<button 
					onclick={triggerMediaAddition}
					disabled={addLoading || !!addFeedback}
					class="h-11 rounded border border-brand-orange/20 hover:border-brand-orange/40 text-brand-orange font-['Rajdhani'] font-bold text-xs uppercase tracking-wider active:scale-95 transition-all select-none disabled:pointer-events-none flex items-center justify-center gap-1.5"
					style="background: rgba(255, 107, 53, 0.05);"
				>
					{#if addLoading}
						<LoadingSpinner size={14} />
						<span>TRANSMITTING</span>
					{:else}
						<svg viewBox="0 0 20 20" class="w-4 h-4 text-brand-orange" fill="currentColor">
							<path fill-rule="evenodd" d="M10 3a.75.75 0 01.75.75v1.5a.75.75 0 01-1.5 0v-1.5A.75.75 0 0110 3zM10 8.5a.75.75 0 01.75.75v5a.75.75 0 01-1.5 0v-5A.75.75 0 0110 8.5zm0-3.5a1 1 0 100 2 1 1 0 000-2z" clip-rule="evenodd" />
							<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-13a1 1 0 11-2 0 1 1 0 012 0zm-1.75 4a.75.75 0 00-.75.75v4a.75.75 0 001.5 0v-4a.75.75 0 00-.75-.75z" clip-rule="evenodd" />
						</svg>
						<span>INJECT TO VAULT</span>
					{/if}
				</button>
			</div>
		</div>
	{/if}
</div>

<style>
	@keyframes fadeIn {
		from { opacity: 0; transform: translateY(4px); }
		to { opacity: 1; transform: translateY(0); }
	}
	.scrollbar-none::-webkit-scrollbar {
		display: none;
	}
	.scrollbar-none {
		-ms-overflow-style: none;
		scrollbar-width: none;
	}
</style>
