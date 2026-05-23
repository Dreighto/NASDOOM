<script lang="ts">
	let { 
		username, 
		plays, 
		lastSeen 
	} = $props<{ 
		username: string; 
		plays: number; 
		lastSeen: Date;
	}>();

	// Format last seen date helper
	const lastSeenStr = $derived.by(() => {
		const d = new Date(lastSeen);
		if (isNaN(d.getTime())) return 'NEVER';
		return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' });
	});
</script>

<div 
	class="flex items-center justify-between gap-3 py-2.5 px-3 rounded border bg-surface/30 select-none transition-all duration-300 hover:bg-tile/50"
	style="border-color: var(--border);"
>
	<!-- User Label info -->
	<div class="flex items-center gap-2.5 min-w-0">
		<div class="w-7 h-7 rounded border border-white/5 bg-tile flex items-center justify-center text-slate-400 font-bold text-xs uppercase font-['Rajdhani']">
			{username.charAt(0)}
		</div>
		<div class="flex flex-col min-w-0">
			<span class="text-xs font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-text truncate leading-tight">
				{username}
			</span>
			<span class="text-[9px] font-semibold font-['Space_Mono'] text-brand-subtle mt-0.5">
				SEEN: {lastSeenStr}
			</span>
		</div>
	</div>

	<!-- Plays count -->
	<div class="flex items-baseline gap-0.5 font-['Space_Mono'] text-xs font-bold text-brand-orange">
		<span>{plays}</span>
		<span class="text-[9px] font-semibold text-slate-500 uppercase">plays</span>
	</div>
</div>
