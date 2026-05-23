<script lang="ts">
	import LoadingSpinner from './LoadingSpinner.svelte';

	let { 
		name, 
		healthy, 
		onRestart 
	} = $props<{ 
		name: string; 
		healthy: boolean; 
		onRestart: () => Promise<void> | void; 
	}>();

	let resetting = $state(false);

	async function handleRestart() {
		if (resetting) return;
		resetting = true;
		try {
			await onRestart();
		} finally {
			resetting = false;
		}
	}
</script>

<div 
	class="flex items-center justify-between gap-4 p-4 rounded-lg border bg-surface relative select-none transition-all duration-300"
	style="
		border-color: var(--border);
	"
>
	<!-- Left Neon Accent Stripe -->
	<div 
		class="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-lg transition-all duration-300"
		style="
			background: {healthy ? 'var(--orange)' : 'var(--pink)'};
			box-shadow: 0 0 8px {healthy ? 'var(--orange)' : 'var(--pink)'};
		"
	></div>

	<!-- Status & Label Meta -->
	<div class="flex flex-col pl-1.5 min-w-0">
		<h4 class="text-sm font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-text truncate leading-tight">
			{name}
		</h4>
		<div class="flex items-center gap-1.5 mt-1 text-[10px] font-bold font-['Space_Mono']">
			<span 
				class="w-1.5 h-1.5 rounded-full transition-all duration-300"
				style="
					background: {healthy ? 'var(--orange)' : 'var(--pink)'};
					box-shadow: 0 0 6px {healthy ? 'var(--orange)' : 'var(--pink)'};
				"
			></span>
			<span style="color: {healthy ? 'var(--orange)' : 'var(--pink)'}; uppercase">
				{healthy ? 'ONLINE' : 'OFFLINE'}
			</span>
		</div>
	</div>

	<!-- Action Trigger (Touch target: 44px x 44px) -->
	<button 
		onclick={handleRestart}
		disabled={resetting}
		class="flex items-center gap-1.5 px-3.5 h-11 rounded border font-['Rajdhani'] font-bold text-xs uppercase tracking-wider active:scale-95 transition-all select-none disabled:pointer-events-none"
		style="
			background: {resetting ? 'var(--muted)' : 'rgba(61, 143, 255, 0.05)'};
			border-color: {resetting ? 'rgba(58, 69, 96, 0.2)' : 'rgba(61, 143, 255, 0.2)'};
			color: {resetting ? 'var(--subtle)' : 'var(--blue)'};
		"
	>
		{#if resetting}
			<LoadingSpinner size={14} color="var(--blue)" />
			<span>RESETTING</span>
		{:else}
			<svg viewBox="0 0 24 24" class="w-4 h-4 text-brand-blue" fill="none" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
			</svg>
			<span>RESTART</span>
		{/if}
	</button>
</div>
