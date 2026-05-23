<script lang="ts">
	import { onMount } from 'svelte';
	import { getSeries, getEpisodes, updateSeries, deleteSeries, type SonarrSeries, type SonarrEpisode } from '$lib/api/sonarr';
	import { getMovies, updateMovie, deleteMovie, type RadarrMovie } from '$lib/api/radarr';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import LibraryFilters from '$lib/components/LibraryFilters.svelte';
	import MediaCard from '$lib/components/MediaCard.svelte';
	import EpisodeRow from '$lib/components/EpisodeRow.svelte';
	import LoadingSpinner from '$lib/components/LoadingSpinner.svelte';

	// Filters Reactive state
	let type = $state<'movie' | 'show'>('movie');
	let statusFilter = $state('all');
	let textQuery = $state('');

	// Data stores
	let movies = $state<RadarrMovie[]>([]);
	let shows = $state<SonarrSeries[]>([]);
	let loading = $state(true);

	// Detail drawer state
	let activeItem = $state<any | null>(null);
	let drawerOpen = $state(false);
	let episodesLoading = $state(false);
	let episodes = $state<SonarrEpisode[]>([]);
	let actionLoading = $state(false);
	let deleteConfirm = $state(false);
	let deleteFilesOption = $state(false);

	// Load everything
	async function loadLibrary() {
		loading = true;
		try {
			const [moviesData, showsData] = await Promise.all([
				getMovies(),
				getSeries()
			]);
			movies = moviesData;
			shows = showsData;
		} catch (e) {
			console.error('Failed to load library data:', e);
		} finally {
			loading = false;
		}
	}

	// Dynamic filtration on client-side loaded data (Fast & Rapid!)
	const filteredItems = $derived.by(() => {
		const rawItems = type === 'movie' ? movies : shows;
		const queryClean = textQuery.trim().toLowerCase();

		return rawItems.filter(item => {
			// 1. Text filter
			if (queryClean && !item.title.toLowerCase().includes(queryClean)) {
				return false;
			}

			// 2. Status filter
			if (statusFilter === 'all') return true;
			
			if (statusFilter === 'monitored') {
				return item.monitored === true;
			}
			if (statusFilter === 'unmonitored') {
				return item.monitored === false;
			}
			
			if (statusFilter === 'missing') {
				if (type === 'movie') {
					return !(item as RadarrMovie).hasFile;
				} else {
					// Sonarr: if files on disk < total episodes
					const stats = (item as SonarrSeries).statistics;
					if (stats) {
						return stats.episodeFileCount < stats.episodeCount;
					}
					return false;
				}
			}

			return true;
		});
	});

	function handleFilterChange(filters: { type: 'movie' | 'show'; status: string; query: string }) {
		type = filters.type;
		statusFilter = filters.status;
		textQuery = filters.query;
	}

	// Tap to inspect item
	async function openInspectSheet(item: any) {
		activeItem = item;
		deleteConfirm = false;
		deleteFilesOption = false;
		drawerOpen = true;

		// If it's a TV show, fetch its episodes
		if (type === 'show' && item.id) {
			episodesLoading = true;
			episodes = [];
			try {
				episodes = await getEpisodes(item.id);
			} catch (e) {
				console.error('Failed to load episodes:', e);
			} finally {
				episodesLoading = false;
			}
		}
	}

	function closeInspectSheet() {
		drawerOpen = false;
		setTimeout(() => {
			if (!drawerOpen) {
				activeItem = null;
				episodes = [];
			}
		}, 300);
	}

	// Toggle Monitored
	async function toggleMonitor() {
		if (!activeItem || !activeItem.id) return;
		actionLoading = true;
		try {
			const targetMonitored = !activeItem.monitored;
			if (type === 'movie') {
				const updated = await updateMovie(activeItem.id, { ...activeItem, monitored: targetMonitored });
				if (updated) {
					activeItem.monitored = targetMonitored;
					// update raw array state
					movies = movies.map(m => m.id === activeItem.id ? { ...m, monitored: targetMonitored } : m);
				}
			} else {
				const updated = await updateSeries(activeItem.id, { ...activeItem, monitored: targetMonitored });
				if (updated) {
					activeItem.monitored = targetMonitored;
					shows = shows.map(s => s.id === activeItem.id ? { ...s, monitored: targetMonitored } : s);
				}
			}
		} catch (e) {
			console.error('Failed to toggle monitor status:', e);
		} finally {
			actionLoading = false;
		}
	}

	// Trigger Delete
	async function triggerDelete() {
		if (!activeItem || !activeItem.id) return;
		actionLoading = true;
		try {
			let success = false;
			if (type === 'movie') {
				success = await deleteMovie(activeItem.id, deleteFilesOption);
				if (success) {
					movies = movies.filter(m => m.id !== activeItem.id);
				}
			} else {
				success = await deleteSeries(activeItem.id, deleteFilesOption);
				if (success) {
					shows = shows.filter(s => s.id !== activeItem.id);
				}
			}

			if (success) {
				closeInspectSheet();
			}
		} catch (e) {
			console.error('Delete failed:', e);
		} finally {
			actionLoading = false;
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
		loadLibrary();
	});
</script>

<div class="flex flex-col gap-4 animate-[fadeIn_0.3s_ease-out]">
	<!-- Page Header -->
	<PageHeader 
		title="LIBRARY VAULT" 
		subtitle="MANAGE MONITORED TITLES IN STORAGE" 
	/>

	<!-- 1. Filters block -->
	<LibraryFilters 
		{type} 
		status={statusFilter} 
		query={textQuery} 
		onChange={handleFilterChange} 
	/>

	<!-- 2. Interactive Library Grid -->
	{#if loading}
		<div class="flex flex-col items-center justify-center py-24 select-none">
			<LoadingSpinner size={32} />
			<span class="text-xs font-['Space_Mono'] text-brand-subtle uppercase mt-2 animate-pulse">// PARSING DIRECTORY SYSTEM...</span>
		</div>
	{:else if filteredItems.length > 0}
		<div class="grid grid-cols-2 gap-3.5 mt-1">
			{#each filteredItems as item (item.id || item.title)}
				<!-- Poster resolver -->
				{@const poster = resolvePoster(item.images)}
				<!-- Status resolver -->
				{@const status = type === 'movie' 
					? ((item as any).hasFile ? 'completed' : (item.monitored ? 'active' : 'unmonitored'))
					: ((item as any).statistics && (item as any).statistics.episodeFileCount >= (item as any).statistics.episodeCount ? 'completed' : (item.monitored ? 'active' : 'unmonitored'))
				}
				<MediaCard 
					title={item.title}
					year={item.year}
					posterUrl={poster}
					{status}
					{type}
					onTap={() => openInspectSheet(item)}
				/>
			{/each}
		</div>
	{:else}
		<div class="flex flex-col items-center justify-center py-16 border border-dashed border-white/5 rounded-lg bg-surface/20 select-none text-center">
			<svg viewBox="0 0 24 24" class="w-10 h-10 text-brand-subtle mb-2 opacity-30" stroke="currentColor" fill="none" stroke-width="1.5">
				<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
			</svg>
			<span class="text-xs font-['Space_Mono'] font-bold text-brand-subtle uppercase">
				No matching elements in library
			</span>
		</div>
	{/if}

	<!-- 3. BOTTOM INSPECT DRAWER SHEET -->
	{#if activeItem}
		{@const poster = resolvePoster(activeItem.images)}
		<!-- Backdrop -->
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div 
			onclick={closeInspectSheet}
			class="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 transition-opacity duration-300"
			class:opacity-100={drawerOpen}
			class:opacity-0={!drawerOpen}
			class:pointer-events-auto={drawerOpen}
			class:pointer-events-none={!drawerOpen}
		></div>

		<!-- Inspect Drawer container -->
		<div 
			class="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[#111520] border-t border-white/10 rounded-t-xl z-50 p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.5)] transition-transform duration-300 transform select-none flex flex-col max-h-[85dvh]"
			style="
				padding-bottom: calc(1.5rem + env(safe-area-inset-bottom));
				transform: {drawerOpen ? 'translateY(0)' : 'translateY(100%)'};
			"
		>
			<!-- Pull line -->
			<div class="w-10 h-1.5 bg-white/10 rounded-full mx-auto mb-4 flex-shrink-0"></div>

			<!-- Header -->
			<div class="flex items-center gap-4 mb-4 pb-4 border-b border-white/5 flex-shrink-0">
				<!-- Poster -->
				<div class="w-14 aspect-[2/3] bg-black/40 rounded overflow-hidden border border-white/5 flex-shrink-0">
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
						{activeItem.title}
					</h3>
					<p class="text-[9px] font-bold font-['Space_Mono'] text-brand-subtle mt-1 uppercase">
						YEAR: {activeItem.year || 'UNKNOWN'} • STATUS: {activeItem.status}
					</p>
				</div>
			</div>

			<!-- Core Inspection Panel / Scrollable list of episodes -->
			<div class="flex-1 overflow-y-auto mb-4 pr-1 scrollbar-thin">
				{#if deleteConfirm}
					<!-- Delete confirmation panel -->
					<div class="p-4 border border-brand-pink/20 rounded-lg bg-brand-pink/5 flex flex-col gap-3 my-2 text-center">
						<span class="text-sm font-bold font-['Rajdhani'] text-brand-pink uppercase tracking-wide">
							// INITIATING VAULT PURGE REQUEST
						</span>
						<p class="text-xs font-['Rajdhani'] text-slate-300 font-medium leading-relaxed leading-normal">
							Are you absolutely sure you want to remove <b class="text-brand-text">"{activeItem.title}"</b> from the library? This operation is permanent.
						</p>
						
						<!-- Checkbox toggle to delete disk files (touch target > 44px) -->
						<!-- svelte-ignore a11y_label_has_associated_control -->
						<label class="flex items-center justify-center gap-3 py-3 rounded border border-white/5 bg-black/30 cursor-pointer text-xs font-['Space_Mono'] font-bold uppercase text-slate-300 active:scale-98 transition-all">
							<input 
								type="checkbox" 
								bind:checked={deleteFilesOption}
								class="w-5 h-5 rounded accent-brand-pink text-brand-pink border-white/10"
							/>
							<span>DELETE MOUNTED HDD FILES</span>
						</label>
					</div>
				{:else if type === 'show'}
					<!-- TV Show Episode lists -->
					<div class="flex flex-col gap-2">
						<span class="text-[10px] font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-subtle block mb-1">
							Episode Logs Index ({episodes.length} files)
						</span>
						{#if episodesLoading}
							<div class="flex items-center justify-center py-10">
								<LoadingSpinner size={20} />
							</div>
						{:else if episodes.length > 0}
							<div class="flex flex-col gap-1.5 max-h-[220px]">
								{#each episodes as ep}
									{@const epStatus = ep.hasFile ? 'completed' : (ep.monitored ? 'active' : 'unmonitored')}
									<EpisodeRow 
										episode={ep.episodeNumber} 
										season={ep.seasonNumber} 
										title={ep.title} 
										airDate={ep.airDate} 
										status={epStatus} 
									/>
								{/each}
							</div>
						{:else}
							<span class="text-[10px] font-bold font-['Space_Mono'] text-brand-subtle text-center py-4">// NO INDEXED EPISODES ON RECORD</span>
						{/if}
					</div>
				{:else}
					<!-- Movie Info panel -->
					<div class="flex flex-col gap-2 p-3 rounded-lg border border-white/5 bg-black/20 text-xs font-['Rajdhani'] uppercase tracking-wider text-slate-300">
						<div class="flex justify-between py-1 border-b border-white/5">
							<span class="text-brand-subtle font-bold">MONITORED:</span>
							<span class="font-['Space_Mono'] text-[10px] font-bold" style="color: {activeItem.monitored ? 'var(--orange)' : 'var(--subtle)'};">
								{activeItem.monitored ? 'YES' : 'NO'}
							</span>
						</div>
						<div class="flex justify-between py-1 border-b border-white/5">
							<span class="text-brand-subtle font-bold">ON HDD DISK:</span>
							<span class="font-['Space_Mono'] text-[10px] font-bold" style="color: {activeItem.hasFile ? 'var(--blue)' : 'var(--pink)'};">
								{activeItem.hasFile ? 'COMPLETED' : 'MISSING'}
							</span>
						</div>
						{#if activeItem.sizeOnDisk}
							<div class="flex justify-between py-1">
								<span class="text-brand-subtle font-bold">VAULT WEIGHT:</span>
								<span class="font-['Space_Mono'] text-[10px] font-bold text-brand-orange">
									{(activeItem.sizeOnDisk / 1024 / 1024 / 1024).toFixed(1)} GB
								</span>
							</div>
						{/if}
					</div>
				{/if}
			</div>

			<!-- Drawer Footer Controls (Touch targets >= 44px) -->
			<div class="flex flex-col gap-2.5 flex-shrink-0 border-t border-white/5 pt-4">
				{#if deleteConfirm}
					<!-- Confirm Purge Actions -->
					<div class="grid grid-cols-2 gap-3.5">
						<button 
							onclick={() => deleteConfirm = false}
							disabled={actionLoading}
							class="h-11 rounded border border-white/10 text-slate-400 font-['Rajdhani'] font-bold text-xs uppercase tracking-wider active:scale-95 transition-all select-none"
						>
							ABORT
						</button>
						<button 
							onclick={triggerDelete}
							disabled={actionLoading}
							class="h-11 rounded border border-brand-pink/20 hover:border-brand-pink/40 text-brand-pink font-['Rajdhani'] font-bold text-xs uppercase tracking-wider active:scale-95 transition-all select-none disabled:pointer-events-none bg-brand-pink/5 flex items-center justify-center gap-1.5"
						>
							{#if actionLoading}
								<LoadingSpinner size={14} color="var(--pink)" />
								<span>PURGING</span>
							{:else}
								<span>CONFIRM PURGE</span>
							{/if}
						</button>
					</div>
				{:else}
					<!-- Primary inspect actions -->
					<div class="grid grid-cols-3 gap-2">
						<!-- Close Button -->
						<button 
							onclick={closeInspectSheet}
							disabled={actionLoading}
							class="h-11 rounded border border-white/10 hover:bg-white/5 text-slate-400 font-['Rajdhani'] font-bold text-xs uppercase tracking-wider active:scale-95 transition-all select-none"
						>
							CLOSE
						</button>

						<!-- Toggle Monitor -->
						<button 
							onclick={toggleMonitor}
							disabled={actionLoading}
							class="h-11 rounded border font-['Rajdhani'] font-bold text-[11px] uppercase tracking-wider active:scale-95 transition-all select-none disabled:pointer-events-none flex items-center justify-center"
							style="
								background: {activeItem.monitored ? 'rgba(255, 184, 0, 0.05)' : 'rgba(255, 107, 53, 0.05)'};
								border-color: {activeItem.monitored ? 'rgba(255, 184, 0, 0.2)' : 'rgba(255, 107, 53, 0.2)'};
								color: {activeItem.monitored ? 'var(--amber)' : 'var(--orange)'};
							"
						>
							{#if actionLoading}
								<LoadingSpinner size={12} />
							{:else}
								<span>{activeItem.monitored ? 'UNMONITOR' : 'MONITOR'}</span>
							{/if}
						</button>

						<!-- Trigger Delete dialog -->
						<button 
							onclick={() => deleteConfirm = true}
							disabled={actionLoading}
							class="h-11 rounded border border-brand-pink/20 hover:border-brand-pink/40 text-brand-pink font-['Rajdhani'] font-bold text-xs uppercase tracking-wider active:scale-95 transition-all select-none bg-brand-pink/5 flex items-center justify-center"
						>
							<span>PURGE</span>
						</button>
					</div>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	@keyframes fadeIn {
		from { opacity: 0; transform: translateY(4px); }
		to { opacity: 1; transform: translateY(0); }
	}
	/* Custom scrollbar */
	.scrollbar-thin::-webkit-scrollbar {
		width: 4px;
	}
	.scrollbar-thin::-webkit-scrollbar-track {
		background: transparent;
	}
	.scrollbar-thin::-webkit-scrollbar-thumb {
		background: rgba(255, 255, 255, 0.1);
		border-radius: 99px;
	}
</style>
