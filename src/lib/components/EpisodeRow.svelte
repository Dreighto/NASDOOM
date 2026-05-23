<script lang="ts">
	import StatusBadge from './StatusBadge.svelte';

	let { 
		episode, 
		season, 
		title, 
		airDate = '', 
		status 
	} = $props<{ 
		episode: number; 
		season: number; 
		title: string; 
		airDate?: string; 
		status: string;
	}>();

	// Format season/episode as S01E01
	const paddedSeason = $derived(String(season).padStart(2, '0'));
	const paddedEpisode = $derived(String(episode).padStart(2, '0'));
	const code = $derived(`S${paddedSeason}E${paddedEpisode}`);
</script>

<div 
	class="flex items-center justify-between gap-3 py-2.5 px-3 rounded border select-none transition-all duration-300 bg-surface/50 hover:bg-tile/50"
	style="border-color: var(--border);"
>
	<!-- Metadata (SxxExx & Title) -->
	<div class="flex flex-col min-w-0">
		<div class="flex items-center gap-2">
			<span class="text-[11px] font-bold font-['Space_Mono'] text-brand-orange">
				{code}
			</span>
			<h4 class="text-xs font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-text truncate leading-tight">
				{title}
			</h4>
		</div>
		{#if airDate}
			<span class="text-[9px] font-medium font-['Space_Mono'] text-brand-subtle mt-0.5">
				Air Date: {airDate}
			</span>
		{/if}
	</div>

	<!-- Status Badge -->
	<div class="flex-shrink-0 scale-90">
		<StatusBadge {status} />
	</div>
</div>
