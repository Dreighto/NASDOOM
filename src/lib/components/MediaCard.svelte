<script lang="ts">
	import StatusBadge from './StatusBadge.svelte';

	let { 
		title, 
		year = undefined, 
		posterUrl = '', 
		status = '', 
		type,
		onTap = undefined
	} = $props<{ 
		title: string; 
		year?: number; 
		posterUrl?: string; 
		status?: string; 
		type: 'movie' | 'show';
		onTap?: () => void;
	}>();

	let imageError = $state(false);

	// Reset image error state when the poster URL changes to handle list element reuse in Svelte
	$effect(() => {
		if (posterUrl) {
			imageError = false;
		}
	});

	// Fallback to high-tech cyberpunk gradients if poster is missing or fails to load
	const fallbackBg = $derived.by(() => {
		if (type === 'movie') {
			return 'linear-gradient(135deg, rgba(255,107,53,0.15) 0%, rgba(107,26,16,0.3) 100%)';
		}
		return 'linear-gradient(135deg, rgba(61,143,255,0.15) 0%, rgba(28,34,53,0.3) 100%)';
	});
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<article 
	class="flex flex-col rounded-lg overflow-hidden border select-none transition-all duration-300 group"
	class:cursor-pointer={onTap !== undefined}
	style="
		background: var(--tile);
		border-color: var(--border);
	"
	onclick={onTap}
>
	<!-- Poster Container (Locked 2:3 ratio) -->
	<div class="relative w-full aspect-[2/3] bg-black/40 overflow-hidden border-b border-white/5">
		{#if posterUrl && !imageError}
			<img 
				src={posterUrl} 
				alt={title} 
				class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
				onerror={() => imageError = true}
				loading="lazy"
				referrerpolicy="no-referrer"
			/>
		{:else}
			<!-- High-Tech Cyberpunk Placeholder -->
			<div 
				class="w-full h-full flex flex-col items-center justify-center p-3 text-center"
				style="background: {fallbackBg};"
			>
				<svg viewBox="0 0 24 24" class="w-8 h-8 opacity-20 mb-2" stroke="currentColor" fill="none" stroke-width="1.5">
					{#if type === 'movie'}
						<path stroke-linecap="round" stroke-linejoin="round" d="M6 20.25h12m-12-3h12m-12-3h12m-12-3h12m-12-3h12m-12-3h12M3 3h18v18H3V3z" />
					{:else}
						<path stroke-linecap="round" stroke-linejoin="round" d="M6 7.5h.008v.008H6V7.5zM6 10.5h.008v.008H6V10.5zm0 3h.008v.008H6v-.008zm3-6h.008v.008H9V7.5zm0 3h.008v.008H9V10.5zm0 3h.008v.008H9v-.008zm3-6h.008v.008h-.008V7.5zm0 3h.008v.008h-.008V10.5zm0 3h.008v.008h-.008v-.008zm3-6h.008v.008H15V7.5zm0 3h.008v.008H15V10.5zm0 3h.008v.008H15v-.008zm3-6h.008v.008H18V7.5zm0 3h.008v.008H18V10.5z" />
					{/if}
				</svg>
				<span class="text-[11px] font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-subtle leading-tight line-clamp-3">
					{title}
				</span>
			</div>
		{/if}

		<!-- Absolute Overlays -->
		<!-- Type Pill (top-left) -->
		<span class="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[8px] font-bold font-['Space_Mono'] uppercase bg-black/70 border border-white/10 text-slate-300 select-none backdrop-blur-md">
			{type}
		</span>

		<!-- Status Badge Overlay (top-right) -->
		{#if status}
			<div class="absolute top-2 right-2 scale-90 origin-top-right">
				<StatusBadge {status} />
			</div>
		{/if}
	</div>

	<!-- Title & Year Meta -->
	<div class="p-2.5 flex flex-col flex-1 justify-between gap-1">
		<h3 class="text-xs font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-text leading-snug line-clamp-2 group-hover:text-brand-orange transition-colors duration-200">
			{title}
		</h3>
		{#if year}
			<span class="text-[10px] font-medium font-['Space_Mono'] text-brand-subtle">
				{year}
			</span>
		{/if}
	</div>
</article>
