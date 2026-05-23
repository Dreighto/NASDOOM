<script lang="ts">
	let { size = 28, color = 'var(--orange)' } = $props<{ size?: number; color?: string }>();
	
	const radius = $derived((size - 4) / 2);
	const circumference = $derived(2 * Math.PI * radius);
</script>

<div class="flex items-center justify-center p-4">
	<svg 
		width={size} 
		height={size} 
		viewBox="0 0 {size} {size}" 
		class="animate-spin"
		style="color: {color};"
	>
		<!-- Background Track -->
		<circle 
			cx={size / 2} 
			cy={size / 2} 
			r={radius} 
			fill="none" 
			stroke="currentColor" 
			stroke-width="2.5" 
			stroke-opacity="0.1"
		/>
		<!-- Active Spinner Track -->
		<circle 
			cx={size / 2} 
			cy={size / 2} 
			r={radius} 
			fill="none" 
			stroke="currentColor" 
			stroke-width="2.5" 
			stroke-linecap="round"
			stroke-dasharray={circumference}
			stroke-dashoffset={circumference * 0.3}
			class="shadow-glow"
		/>
	</svg>
</div>

<style>
	.shadow-glow {
		filter: drop-shadow(0 0 4px currentColor);
	}
</style>
