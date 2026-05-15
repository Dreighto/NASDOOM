<script lang="ts">
	import { onMount } from 'svelte';
	import NavBar from '$lib/components/NavBar.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import LibraryFilters from '$lib/components/LibraryFilters.svelte';
	import MediaCard from '$lib/components/MediaCard.svelte';
	import EpisodeRow from '$lib/components/EpisodeRow.svelte';
	import SectionLabel from '$lib/components/SectionLabel.svelte';
	import LoadingSpinner from '$lib/components/LoadingSpinner.svelte';
	import { getMovies, deleteMovie } from '$lib/api/radarr';
	import { getSeries, deleteSeries, getEpisodes } from '$lib/api/sonarr';
	import type { Movie } from '$lib/api/radarr';
	import type { Series, Episode } from '$lib/api/sonarr';

	let filterType = $state<'movie' | 'series'>('movie');
	let filterStatus = $state<'all' | 'monitored' | 'unmonitored'>('all');
	let filterQuery = $state('');
	let allMovies = $state<Movie[]>([]);
	let allSeries = $state<Series[]>([]);
	let expandedId = $state<number | null>(null);
	let episodeCache = $state<Record<number, Episode[]>>({});
	let loading = $state(true);
	let error = $state('');

	const filteredMovies = $derived(
		allMovies.filter((m) => {
			if (filterStatus === 'monitored' && !m.monitored) return false;
			if (filterStatus === 'unmonitored' && m.monitored) return false;
			if (filterQuery && !m.title.toLowerCase().includes(filterQuery.toLowerCase())) return false;
			return true;
		})
	);

	const filteredSeries = $derived(
		allSeries.filter((s) => {
			if (filterStatus === 'monitored' && !s.monitored) return false;
			if (filterStatus === 'unmonitored' && s.monitored) return false;
			if (filterQuery && !s.title.toLowerCase().includes(filterQuery.toLowerCase())) return false;
			return true;
		})
	);

	onMount(async () => {
		try {
			const [movies, series] = await Promise.all([getMovies(), getSeries()]);
			allMovies = movies;
			allSeries = series;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load library';
		} finally {
			loading = false;
		}
	});

	async function handleDeleteMovie(id: number, title: string) {
		if (!confirm(`Delete "${title}" from Radarr?`)) return;
		try {
			await deleteMovie(id);
			allMovies = allMovies.filter((m) => m.id !== id);
		} catch {
			alert('Failed to delete movie');
		}
	}

	async function handleDeleteSeries(id: number, title: string) {
		if (!confirm(`Delete "${title}" from Sonarr?`)) return;
		try {
			await deleteSeries(id);
			allSeries = allSeries.filter((s) => s.id !== id);
			if (expandedId === id) expandedId = null;
		} catch {
			alert('Failed to delete series');
		}
	}

	async function toggleExpand(seriesId: number) {
		if (expandedId === seriesId) {
			expandedId = null;
			return;
		}
		expandedId = seriesId;
		if (!episodeCache[seriesId]) {
			try {
				const episodes = await getEpisodes(seriesId);
				episodeCache = { ...episodeCache, [seriesId]: episodes };
			} catch {
				episodeCache = { ...episodeCache, [seriesId]: [] };
			}
		}
	}

	function posterUrl(images: { coverType: string; remoteUrl?: string; url: string }[]): string {
		const poster = images.find((i) => i.coverType === 'poster');
		return poster?.remoteUrl ?? poster?.url ?? '';
	}
</script>

<NavBar />

<main class="content">
	<PageHeader title="Library" />

	<LibraryFilters
		bind:type={filterType}
		bind:status={filterStatus}
		bind:query={filterQuery}
	/>

	{#if loading}
		<div class="spinner-wrap">
			<LoadingSpinner />
		</div>
	{:else if error}
		<p class="error">{error}</p>
	{:else if filterType === 'movie'}
		<SectionLabel text="Movies" count={filteredMovies.length} />
		{#each filteredMovies as movie (movie.id)}
			<MediaCard
				title={movie.title}
				year={movie.year}
				overview={movie.overview}
				posterUrl={posterUrl(movie.images)}
				monitored={movie.monitored}
				type="movie"
				onDelete={() => handleDeleteMovie(movie.id, movie.title)}
			/>
		{:else}
			<p class="empty">No movies match your filters.</p>
		{/each}
	{:else}
		<SectionLabel text="TV Shows" count={filteredSeries.length} />
		{#each filteredSeries as series (series.id)}
			<div class="series-block">
				<MediaCard
					title={series.title}
					year={series.year}
					overview={series.overview}
					posterUrl={posterUrl(series.images)}
					monitored={series.monitored}
					type="series"
					onDelete={() => handleDeleteSeries(series.id, series.title)}
				/>
				<button
					class="expand-btn"
					onclick={() => toggleExpand(series.id)}
					aria-label={expandedId === series.id ? 'Collapse episodes' : 'Expand episodes'}
				>
					{expandedId === series.id ? 'Hide Episodes' : 'Show Episodes'}
				</button>

				{#if expandedId === series.id}
					<div class="episodes">
						{#if !episodeCache[series.id]}
							<LoadingSpinner />
						{:else if episodeCache[series.id].length === 0}
							<p class="empty">No episodes found.</p>
						{:else}
							{#each episodeCache[series.id] as ep (ep.id)}
								<EpisodeRow
									season={ep.seasonNumber}
									episode={ep.episodeNumber}
									title={ep.title}
									airDate={ep.airDate}
									hasFile={ep.hasFile}
									monitored={ep.monitored}
								/>
							{/each}
						{/if}
					</div>
				{/if}
			</div>
		{:else}
			<p class="empty">No shows match your filters.</p>
		{/each}
	{/if}
</main>

<BottomNav />

<style>
	.content {
		padding-top: 48px;
		padding-bottom: calc(56px + env(safe-area-inset-bottom));
		padding-left: 16px;
		padding-right: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.spinner-wrap {
		display: flex;
		justify-content: center;
		padding: 40px 0;
	}

	.error {
		color: var(--pink);
		font-family: Rajdhani, sans-serif;
		text-align: center;
		padding: 24px;
	}

	.empty {
		color: var(--subtle);
		font-family: Rajdhani, sans-serif;
		font-size: 0.9rem;
		text-align: center;
		padding: 16px;
	}

	.series-block {
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.expand-btn {
		background: var(--muted);
		border: none;
		border-top: 1px solid var(--border);
		color: var(--orange);
		font-family: Rajdhani, sans-serif;
		font-weight: 600;
		font-size: 0.85rem;
		padding: 6px 12px;
		cursor: pointer;
		text-align: left;
	}

	.expand-btn:hover {
		background: var(--tile);
	}

	.episodes {
		border: 1px solid var(--border);
		border-top: none;
		border-radius: 0 0 6px 6px;
	}
</style>
