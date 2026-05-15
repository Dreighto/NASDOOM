<script lang="ts">
	import NavBar from '$lib/components/NavBar.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import SearchInput from '$lib/components/SearchInput.svelte';
	import QualityProfileSelector from '$lib/components/QualityProfileSelector.svelte';
	import MediaCard from '$lib/components/MediaCard.svelte';
	import * as sonarr from '$lib/api/sonarr.js';
	import * as radarr from '$lib/api/radarr.js';
	import type { SeriesLookup } from '$lib/api/sonarr.js';
	import type { MovieLookup } from '$lib/api/radarr.js';
	import type { QualityProfile } from '$lib/api/sonarr.js';

	let query = $state('');
	let type = $state<'movie' | 'series'>('series');
	let results = $state<(SeriesLookup | MovieLookup)[]>([]);
	let profiles = $state<QualityProfile[]>([]);
	let selectedProfile = $state<number | null>(null);
	let loading = $state(false);
	let addedIds = $state(new Set<number>());
	let errorMsg = $state<string | null>(null);
	let rootFolder = $state('');
	let abortController: AbortController | null = null;

	$effect(() => {
		const controller = new AbortController();
		abortController?.abort();
		abortController = controller;
		void loadForType(type, controller.signal);
		return () => controller.abort();
	});

	async function loadForType(t: 'movie' | 'series', signal: AbortSignal) {
		results = [];
		query = '';
		errorMsg = null;
		try {
			const p =
				t === 'series' ? await sonarr.getQualityProfiles() : await radarr.getQualityProfiles();
			profiles = p as unknown as QualityProfile[];
			selectedProfile = p[0]?.id ?? null;
		} catch {
			/* service unreachable — user sees empty dropdown */
		}
		try {
			const res = await fetch(
				`/api/${t === 'series' ? 'sonarr' : 'radarr'}/api/v3/rootfolder`,
				{ signal }
			);
			if (!res.ok) throw new Error('rootfolder fetch failed: ' + res.status);
			const folders: { path: string }[] = await res.json();
			rootFolder = folders[0]?.path ?? (t === 'series' ? '/tv' : '/movies');
		} catch {
			rootFolder = t === 'series' ? '/tv' : '/movies';
		}
	}

	async function handleSearch(q: string) {
		loading = true;
		errorMsg = null;
		try {
			results =
				type === 'series' ? await sonarr.searchSeries(q) : await radarr.searchMovies(q);
		} catch {
			errorMsg = 'Search failed. Check service connection.';
			results = [];
		} finally {
			loading = false;
		}
	}

	async function handleAdd(item: SeriesLookup | MovieLookup) {
		if (!selectedProfile) {
			errorMsg = 'Select a quality profile first.';
			return;
		}
		errorMsg = null;
		try {
			if (type === 'series') {
				const s = item as SeriesLookup;
				await sonarr.addSeries({
					title: s.title,
					tvdbId: s.tvdbId,
					qualityProfileId: selectedProfile,
					languageProfileId: 1,
					titleSlug: s.titleSlug,
					images: s.images,
					seasons: s.seasons,
					path: `${rootFolder}/${s.title}`,
					monitored: true,
					seasonFolder: true,
					addOptions: { searchForMissingEpisodes: true }
				});
				addedIds = new Set([...addedIds, s.tvdbId]);
			} else {
				const m = item as MovieLookup;
				await radarr.addMovie({
					title: m.title,
					tmdbId: m.tmdbId,
					qualityProfileId: selectedProfile,
					titleSlug: m.titleSlug,
					images: m.images,
					year: m.year,
					rootFolderPath: rootFolder,
					monitored: true,
					minimumAvailability: 'announced',
					addOptions: { searchForMovie: true }
				});
				addedIds = new Set([...addedIds, m.tmdbId]);
			}
		} catch {
			errorMsg = 'Failed to add. It may already exist in your library.';
		}
	}

	function getItemId(item: SeriesLookup | MovieLookup): number {
		return type === 'series' ? (item as SeriesLookup).tvdbId : (item as MovieLookup).tmdbId;
	}

	function getPosterUrl(item: SeriesLookup | MovieLookup): string | undefined {
		return type === 'series'
			? (item as SeriesLookup).remotePoster
			: (item as MovieLookup).remotePoster;
	}
</script>

<div class="page">
	<NavBar />
	<div class="content">
		<PageHeader title="Search & Add" />

		<div class="type-toggle">
			<button class="pill" class:active={type === 'series'} onclick={() => (type = 'series')}>
				TV Shows
			</button>
			<button class="pill" class:active={type === 'movie'} onclick={() => (type = 'movie')}>
				Movies
			</button>
		</div>

		<SearchInput
			bind:value={query}
			{loading}
			onsearch={handleSearch}
			placeholder={type === 'series' ? 'Search TV shows...' : 'Search movies...'}
		/>

		{#if profiles.length > 0}
			<div class="profile-row">
				<QualityProfileSelector {profiles} bind:selected={selectedProfile} />
			</div>
		{/if}

		{#if errorMsg}
			<p class="error">{errorMsg}</p>
		{/if}

		{#if results.length > 0}
			<div class="results">
				{#each results as item (getItemId(item))}
					{@const id = getItemId(item)}
					{@const added = addedIds.has(id)}
					<div class="result-wrap">
						<MediaCard
							title={item.title}
							year={item.year}
							overview={item.overview}
							posterUrl={getPosterUrl(item)}
							{type}
							onAdd={added ? undefined : () => handleAdd(item)}
						/>
						{#if added}
							<span class="added-badge">ADDED</span>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</div>
	<BottomNav />
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
		background: var(--base);
	}

	.content {
		flex: 1;
		padding: 64px 16px 72px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.type-toggle {
		display: flex;
		gap: 8px;
	}

	.pill {
		flex: 1;
		padding: 8px 16px;
		background: var(--tile);
		border: 1px solid var(--border);
		border-radius: 20px;
		color: var(--subtle);
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
		font-size: 0.9rem;
		cursor: pointer;
		transition:
			color 0.15s,
			border-color 0.15s;
	}

	.pill.active {
		color: var(--orange);
		border-color: var(--orange);
	}

	.profile-row {
		display: flex;
		flex-direction: column;
	}

	.error {
		font-family: 'Space Mono', monospace;
		font-size: 0.75rem;
		color: var(--pink);
		margin: 0;
	}

	.results {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.result-wrap {
		position: relative;
	}

	.added-badge {
		position: absolute;
		top: 8px;
		right: 8px;
		background: var(--orange);
		color: #000;
		font-family: 'Space Mono', monospace;
		font-size: 0.6rem;
		font-weight: 700;
		padding: 2px 6px;
		border-radius: 4px;
		pointer-events: none;
	}
</style>
