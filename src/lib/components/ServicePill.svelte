<script lang="ts">
	let { name, healthy } = $props<{ name: string; healthy: boolean }>();
</script>

<div 
	class="flex items-center gap-2 px-3 py-1.5 rounded-md border select-none transition-all duration-300 bg-black/30"
	style="
		border-color: {healthy ? 'rgba(255, 107, 53, 0.15)' : 'rgba(255, 45, 122, 0.15)'};
	"
>
	<span 
		class="w-2 h-2 rounded-full transition-all duration-300"
		class:animate-pulse={!healthy}
		style="
			background: {healthy ? 'var(--orange)' : 'var(--pink)'};
			box-shadow: 0 0 6px {healthy ? 'var(--orange)' : 'var(--pink)'};
		"
	></span>
	<span class="text-sm font-semibold font-['Rajdhani'] uppercase tracking-wider text-brand-text">
		{name}
	</span>
</div>
