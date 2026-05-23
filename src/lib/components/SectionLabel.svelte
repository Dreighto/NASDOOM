<script lang="ts">
	let { label, count = undefined } = $props<{ label: string; count?: number }>();
</script>

<div class="flex items-center justify-between py-2 border-b border-white/5 mb-3 select-none">
	<span class="text-xs font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-subtle">
		{label}
	</span>
	{#if count !== undefined}
		<span class="text-xs font-['Space_Mono'] font-bold text-brand-orange bg-brand-orange/5 px-1.5 py-0.5 rounded border border-brand-orange/10 min-w-[20px] text-center">
			{count}
		</span>
	{/if}
</div>
