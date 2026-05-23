<script lang="ts">
	import type { DownloadItem } from '$lib/stores/downloads.svelte';
	import StatusBadge from './StatusBadge.svelte';

	let { item } = $props<{ item: DownloadItem }>();

	// Format size helper (GB or MB)
	const sizeTotalStr = $derived(item.sizeTotal < 0.1 
		? `${(item.sizeTotal * 1024).toFixed(0)} MB` 
		: `${item.sizeTotal.toFixed(1)} GB`
	);
	const sizeRemainingStr = $derived(item.sizeRemaining < 0.1 
		? `${(item.sizeRemaining * 1024).toFixed(0)} MB` 
		: `${item.sizeRemaining.toFixed(1)} GB`
	);

	// Format ETA helper
	const etaStr = $derived.by(() => {
		if (item.etaSeconds === null || item.etaSeconds === undefined) return '--:--';
		if (item.etaSeconds === 0) return '0s';
		
		const secs = item.etaSeconds;
		if (secs < 60) return `${secs}s`;
		const mins = Math.floor(secs / 60);
		if (mins < 60) return `${mins}m ${secs % 60}s`;
		const hrs = Math.floor(mins / 60);
		return `${hrs}h ${mins % 60}m`;
	});

	// Client badge colors
	const clientBadgeColor = $derived(item.source === 'sabnzbd' ? 'var(--orange)' : 'var(--blue)');
</script>

<div 
	class="flex flex-col gap-2.5 p-3.5 rounded-lg border select-none transition-all duration-300"
	style="
		background: var(--tile);
		border-color: var(--border);
	"
>
	<!-- Row 1: Source & Title -->
	<div class="flex items-start justify-between gap-3">
		<div class="flex flex-col min-w-0">
			<!-- Client Indicator -->
			<span 
				class="text-[8px] font-bold font-['Space_Mono'] uppercase tracking-wider px-1 py-0.5 rounded w-max border select-none leading-none mb-1 bg-black/40"
				style="
					color: {clientBadgeColor};
					border-color: {clientBadgeColor}30;
				"
			>
				{item.source}
			</span>
			<h4 class="text-xs font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-text truncate leading-tight">
				{item.name}
			</h4>
		</div>
		<div class="flex-shrink-0 scale-90">
			<StatusBadge status={item.status} />
		</div>
	</div>

	<!-- Row 2: Progress Gauge -->
	<div class="flex flex-col gap-1">
		<div class="w-full h-1.5 rounded bg-muted overflow-hidden border border-white/5 relative">
			<div 
				class="h-full rounded-r transition-all duration-300 ease-out"
				style="
					width: {item.progressPercent}%;
					background: var(--orange);
					box-shadow: 0 0 6px rgba(255, 107, 53, 0.6);
				"
			></div>
		</div>
		<div class="flex justify-between text-[10px] font-['Space_Mono'] text-brand-subtle font-semibold">
			<span>{item.progressPercent}%</span>
			<span>{sizeRemainingStr} of {sizeTotalStr} left</span>
		</div>
	</div>

	<!-- Row 3: Live Telemetry Speed & ETA -->
	<div class="flex items-center justify-between border-t border-white/5 pt-2 font-['Space_Mono'] text-[10px] font-bold">
		<div class="flex items-center gap-1 text-slate-400">
			<svg viewBox="0 0 24 24" class="w-3 h-3 text-brand-orange" fill="none" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
			</svg>
			<span>{item.speedMBps.toFixed(1)} MB/s</span>
		</div>
		<div class="flex items-center gap-1 text-slate-400">
			<svg viewBox="0 0 24 24" class="w-3 h-3 text-brand-blue" fill="none" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
			</svg>
			<span>ETA: {etaStr}</span>
		</div>
	</div>
</div>
