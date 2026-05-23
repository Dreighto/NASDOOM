<script lang="ts">
	let { 
		name, 
		completedAt, 
		sizeGB, 
		source 
	} = $props<{ 
		name: string; 
		completedAt: Date; 
		sizeGB: number; 
		source: 'sabnzbd' | 'nzbget' 
	}>();

	// Format completed time helper
	const timeStr = $derived.by(() => {
		const d = new Date(completedAt);
		if (isNaN(d.getTime())) return '--:--';
		return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' });
	});

	// Format size helper
	const sizeStr = $derived(sizeGB < 0.1 
		? `${(sizeGB * 1024).toFixed(0)} MB` 
		: `${sizeGB.toFixed(1)} GB`
	);
</script>

<div 
	class="flex items-center justify-between gap-3 py-2.5 px-1 border-b select-none transition-all duration-300"
	style="border-color: var(--border);"
>
	<!-- Item Name & Source -->
	<div class="flex flex-col min-w-0">
		<h4 class="text-xs font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-text truncate leading-tight">
			{name}
		</h4>
		<div class="flex items-center gap-1.5 mt-1 text-[9px] font-medium font-['Space_Mono'] text-brand-subtle">
			<span 
				class="uppercase px-1 py-0.2 rounded bg-black/40 border border-white/5"
				style="color: {source === 'sabnzbd' ? 'var(--orange)' : 'var(--blue)'};"
			>
				{source}
			</span>
			<span>{timeStr}</span>
		</div>
	</div>

	<!-- Size Badge -->
	<div class="flex-shrink-0 text-right font-['Space_Mono'] text-xs font-bold text-slate-300">
		{sizeStr}
	</div>
</div>
