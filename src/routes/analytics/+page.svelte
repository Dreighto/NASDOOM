<script lang="ts">
	import { onMount } from 'svelte';
	import { getPlaysByDate, getUsersTable, type TautulliUserRow } from '$lib/api/tautulli';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import SectionLabel from '$lib/components/SectionLabel.svelte';
	import WatchChart from '$lib/components/WatchChart.svelte';
	import UserStatRow from '$lib/components/UserStatRow.svelte';
	import InactiveUserCard from '$lib/components/InactiveUserCard.svelte';
	import LoadingSpinner from '$lib/components/LoadingSpinner.svelte';

	interface ChartDataPoint {
		date: string;
		count: number;
	}

	let loading = $state(true);
	let chartData = $state<ChartDataPoint[]>([]);
	let users = $state<TautulliUserRow[]>([]);

	// Derived lists for active and inactive users
	const activeUsers = $derived(
		users.filter(u => u.is_active).sort((a, b) => b.play_count - a.play_count)
	);

	const inactiveUsers = $derived(
		users.filter(u => !u.is_active)
	);

	async function loadTelemetry() {
		try {
			const [playsHistory, usersList] = await Promise.all([
				getPlaysByDate(),
				getUsersTable()
			]);

			// Parse plays history into graph structure
			if (playsHistory?.categories && playsHistory.series?.[0]?.data) {
				chartData = playsHistory.categories.map((date, idx) => ({
					date,
					count: playsHistory.series[0].data[idx] || 0
				}));
			}

			users = usersList;
		} catch (e) {
			console.error('Failed to load analytics telemetry:', e);
		} finally {
			loading = false;
		}
	}

	// Simulated revocation of a Plex share token
	async function handleRevokeShare(userId: string) {
		// Premium micro-animation: simulate 1s processing, then filter out of Svelte 5 state
		return new Promise<void>((resolve) => {
			setTimeout(() => {
				users = users.filter(u => u.user_id !== userId);
				resolve();
			}, 1000);
		});
	}

	onMount(() => {
		loadTelemetry();
	});
</script>

<div class="flex flex-col gap-5 animate-[fadeIn_0.4s_ease-out]">
	<PageHeader 
		title="ANALYTICS VAULT" 
		subtitle="TELEMETRY HISTOGRAMS & AUDIT LOGS" 
	/>

	{#if loading}
		<div class="flex flex-col items-center justify-center p-16 border border-white/5 bg-surface rounded-lg">
			<LoadingSpinner size={28} />
			<span class="text-[10px] font-['Space_Mono'] text-brand-subtle uppercase mt-3 tracking-widest">
				LOADING METRICS...
			</span>
		</div>
	{:else}
		<!-- 1. Play history interactive chart -->
		<div class="flex flex-col gap-2">
			<SectionLabel label="Historical Streams Timeline" />
			<WatchChart data={chartData} />
		</div>

		<!-- 2. Active Streaming Users -->
		<div class="flex flex-col gap-2">
			<SectionLabel label="Active accounts" count={activeUsers.length || undefined} />
			
			{#if activeUsers.length > 0}
				<div class="flex flex-col gap-2">
					{#each activeUsers as user (user.user_id)}
						<UserStatRow 
							username={user.username}
							plays={user.play_count}
							lastSeen={new Date(user.last_seen * 1000)}
						/>
					{/each}
				</div>
			{:else}
				<div class="flex items-center justify-center p-6 border border-brand-orange/5 bg-tile rounded-lg font-['Space_Mono'] text-[10px] text-brand-subtle uppercase">
					// NO ACTIVE PLEX ACCOUNTS DISCOVERED
				</div>
			{/if}
		</div>

		<!-- 3. Inactive Flagged Shares -->
		<div class="flex flex-col gap-2 pb-6">
			<SectionLabel label="Flagged Inactive Accounts (>30 days)" count={inactiveUsers.length || undefined} />

			{#if inactiveUsers.length > 0}
				<div class="flex flex-col gap-2">
					{#each inactiveUsers as user (user.user_id)}
						<InactiveUserCard 
							username={user.username}
							lastSeen={new Date(user.last_seen * 1000)}
							onRevoke={() => handleRevokeShare(user.user_id)}
						/>
					{/each}
				</div>
			{:else}
				<div class="flex items-center justify-center p-6 border border-brand-orange/5 bg-tile rounded-lg font-['Space_Mono'] text-[10px] text-brand-subtle uppercase">
					// NO INACTIVE ACCOUNTS DETECTED
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	@keyframes fadeIn {
		from { opacity: 0; transform: translateY(4px); }
		to { opacity: 1; transform: translateY(0); }
	}
</style>
