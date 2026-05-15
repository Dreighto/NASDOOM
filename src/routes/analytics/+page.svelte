<script lang="ts">
	import { onMount } from 'svelte';
	import NavBar from '$lib/components/NavBar.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import StatTile from '$lib/components/StatTile.svelte';
	import WatchChart from '$lib/components/WatchChart.svelte';
	import SectionLabel from '$lib/components/SectionLabel.svelte';
	import UserStatRow from '$lib/components/UserStatRow.svelte';
	import InactiveUserCard from '$lib/components/InactiveUserCard.svelte';
	import LoadingSpinner from '$lib/components/LoadingSpinner.svelte';
	import {
		getHomeStats,
		getPlayHistory,
		getUserStats,
		getInactiveUsers
	} from '$lib/api/tautulli';
	import type { TautulliUser } from '$lib/api/tautulli';
	import { getLibraries, getUnwatched } from '$lib/api/plex';
	import type { PlexMediaItem } from '$lib/api/plex';

	let loading = $state(true);
	let error = $state('');

	let totalPlays = $state('—');
	let topUser = $state('—');
	let topTitle = $state('—');
	let chartData = $state<Array<{ date: string; count: number }>>([]);
	let userStats = $state<TautulliUser[]>([]);
	let inactiveUsers = $state<TautulliUser[]>([]);
	let unwatchedItems = $state<PlexMediaItem[]>([]);

	onMount(async () => {
		try {
			const [homeStats, history, users, inactive, libraries] = await Promise.all([
				getHomeStats(),
				getPlayHistory({ limit: 500 }),
				getUserStats(),
				getInactiveUsers(30),
				getLibraries()
			]);

			const unwatchedArrays = await Promise.all(
				libraries.map((lib) => getUnwatched(lib.key).catch(() => []))
			);
			unwatchedItems = unwatchedArrays.flat().slice(0, 50);

			// Extract stat tiles from homeStats
			const playsStatObj = homeStats.find((s) => s.stat_id === 'plays_by_date');
			if (playsStatObj && playsStatObj.rows.length > 0) {
				const sum = playsStatObj.rows.reduce((acc, r) => acc + (r.total_plays ?? 0), 0);
				totalPlays = String(sum);
			} else if (homeStats.length > 0) {
				const sum = homeStats.reduce((acc, s) => acc + (s.rows[0]?.total_plays ?? 0), 0);
				totalPlays = sum > 0 ? String(sum) : '—';
			}

			const topUserStat = homeStats.find((s) => s.stat_id === 'top_users');
			if (topUserStat && topUserStat.rows.length > 0) {
				topUser = topUserStat.rows[0].friendly_name ?? topUserStat.rows[0].user ?? '—';
			}

			const topTitleStat =
				homeStats.find((s) => s.stat_id === 'top_movies') ??
				homeStats.find((s) => s.stat_id === 'top_tv');
			if (topTitleStat && topTitleStat.rows.length > 0) {
				topTitle = topTitleStat.rows[0].title ?? '—';
			}

			// Build chart: plays per day for last 30 days
			const today = new Date();
			const dateMap = new Map<string, number>();
			for (let i = 29; i >= 0; i--) {
				const d = new Date(today);
				d.setDate(today.getDate() - i);
				dateMap.set(d.toISOString().slice(0, 10), 0);
			}
			for (const item of history) {
				const dateKey = new Date(item.date * 1000).toISOString().slice(0, 10);
				if (dateMap.has(dateKey)) {
					dateMap.set(dateKey, (dateMap.get(dateKey) ?? 0) + 1);
				}
			}
			chartData = Array.from(dateMap.entries()).map(([date, count]) => ({ date, count }));

			// Sort users by plays desc
			userStats = [...users].sort((a, b) => b.plays - a.plays);
			inactiveUsers = inactive;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load analytics';
		} finally {
			loading = false;
		}
	});
</script>

<NavBar />

<main class="content">
	<PageHeader title="Analytics" />

	{#if loading}
		<div class="spinner-wrap">
			<LoadingSpinner />
		</div>
	{:else if error}
		<p class="error">{error}</p>
	{:else}
		<div class="stat-row">
			<StatTile label="Total Plays" value={totalPlays} />
			<StatTile label="Top User" value={topUser} />
			<StatTile label="Top Title" value={topTitle} />
		</div>

		<WatchChart data={chartData} />

		<SectionLabel text="User Activity" />
		<div class="user-list">
			{#each userStats as u (u.user_id)}
				<UserStatRow
					username={u.friendly_name || u.username}
					playCount={u.plays}
					lastSeen={u.last_played}
					thumb={u.thumb}
				/>
			{:else}
				<p class="empty">No user data.</p>
			{/each}
		</div>

		<SectionLabel text="Inactive Users" />
		<div class="inactive-list">
			{#each inactiveUsers as u (u.user_id)}
				<InactiveUserCard
					username={u.friendly_name || u.username}
					lastSeen={u.last_played}
					daysSinceActive={u.days_since_last_seen}
				/>
			{:else}
				<p class="empty">No inactive users.</p>
			{/each}
		</div>

		<SectionLabel text="Unwatched Content" />
		{#each unwatchedItems as item (item.ratingKey)}
			<div class="unwatched-row">
				<span class="unwatched-title">{item.title}{item.year ? ` (${item.year})` : ''}</span>
				<span class="unwatched-badge unwatched-badge--{item.type}">{item.type}</span>
			</div>
		{:else}
			<p class="empty">No unwatched content.</p>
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
	}

	.spinner-wrap {
		display: flex;
		justify-content: center;
		padding: 48px 0;
	}

	.stat-row {
		display: flex;
		gap: 8px;
		margin-top: 8px;
		margin-bottom: 16px;
	}

	.user-list,
	.inactive-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.error {
		color: var(--pink);
		font-family: 'Space Mono', monospace;
		font-size: 0.85rem;
		padding: 16px 0;
	}

	.empty {
		font-family: 'Space Mono', monospace;
		font-size: 0.75rem;
		color: var(--subtle);
		padding: 8px 0;
	}

	.unwatched-row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 0;
		border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.08));
	}

	.unwatched-title {
		flex: 1;
		font-family: 'Space Mono', monospace;
		font-size: 0.8rem;
		color: var(--text, #e0e0e0);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.unwatched-badge {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		text-transform: uppercase;
		padding: 2px 6px;
		border-radius: 4px;
		flex-shrink: 0;
	}

	.unwatched-badge--movie {
		background: rgba(100, 149, 237, 0.2);
		color: cornflowerblue;
	}

	.unwatched-badge--show {
		background: rgba(144, 238, 144, 0.15);
		color: lightgreen;
	}
</style>
