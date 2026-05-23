<script lang="ts">
	let { label, usedGB, totalGB } = $props<{ label: string; usedGB: number; totalGB: number }>();

	const freeGB = $derived(Math.max(0, totalGB - usedGB));
	const percentUsed = $derived(totalGB > 0 ? Math.round((usedGB / totalGB) * 100) : 0);

	// Thermals: Warning color transitions above 80%
	const barColor = $derived(percentUsed >= 80 ? 'var(--pink)' : 'var(--amber)');
</script>

<div class="flex flex-col gap-1.5 p-3.5 rounded-lg border bg-surface select-none" style="border-color: var(--border);">
	<!-- Labels -->
	<div class="flex items-center justify-between text-xs font-['Rajdhani']">
		<span class="font-bold uppercase tracking-wider text-brand-text">{label}</span>
		<div class="font-['Space_Mono'] font-medium text-brand-subtle flex items-center gap-1">
			<span style="color: {barColor};">{percentUsed}%</span>
			<span>({usedGB.toFixed(1)} / {totalGB.toFixed(1)} GB)</span>
		</div>
	</div>

	<!-- Progress Track -->
	<div class="w-full h-2 rounded bg-muted overflow-hidden relative border border-white/5">
		<div 
			class="h-full rounded-r transition-all duration-500 ease-out"
			style="
				width: {percentUsed}%;
				background: {barColor};
				box-shadow: 0 0 8px {barColor}80;
			"
		></div>
	</div>

	<!-- Extra statistics -->
	<div class="flex justify-between text-[10px] font-['Space_Mono'] text-brand-subtle font-semibold uppercase">
		<span>Used: {usedGB.toFixed(1)} GB</span>
		<span>Free: {freeGB.toFixed(1)} GB</span>
	</div>
</div>
