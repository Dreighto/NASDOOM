<script lang="ts">
	let { 
		label, 
		value, 
		unit = '', 
		color = 'var(--text)' 
	} = $props<{ 
		label: string; 
		value: string | number; 
		unit?: string; 
		color?: string;
	}>();
</script>

<div 
	class="flex flex-col flex-1 p-3.5 rounded-lg border select-none transition-all duration-300 hover:border-brand-orange/20"
	style="
		background: var(--tile);
		border-color: var(--border);
	"
>
	<span class="text-[11px] font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-subtle mb-1">
		{label}
	</span>
	<div class="flex items-baseline gap-1 font-['Space_Mono']">
		<span class="text-2xl font-bold tracking-tight" style="color: {color}; filter: drop-shadow(0 0 8px {color === 'var(--text)' ? 'transparent' : color + '33'});">
			{value}
		</span>
		{#if unit}
			<span class="text-xs font-bold text-slate-500">{unit}</span>
		{/if}
	</div>
</div>
