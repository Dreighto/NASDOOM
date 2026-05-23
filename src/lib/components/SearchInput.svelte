<script lang="ts">
	import LoadingSpinner from './LoadingSpinner.svelte';

	let { 
		placeholder = 'SEARCH MATRIX...', 
		onSubmit, 
		loading = false 
	} = $props<{ 
		placeholder?: string; 
		onSubmit: (query: string) => void; 
		loading?: boolean;
	}>();

	let query = $state('');

	function handleFormSubmit(e: Event) {
		e.preventDefault();
		if (query.trim() && !loading) {
			onSubmit(query.trim());
		}
	}
</script>

<form 
	onsubmit={handleFormSubmit} 
	class="flex items-center w-full h-12 rounded border bg-surface/50 overflow-hidden relative select-none transition-all duration-300 focus-within:border-brand-orange/40"
	style="border-color: var(--border);"
>
	<!-- Glowing accent left border -->
	<div class="absolute left-0 top-0 bottom-0 w-1 bg-brand-orange/20 focus-within:bg-brand-orange"></div>

	<!-- Input field -->
	<input 
		type="text" 
		bind:value={query}
		{placeholder}
		disabled={loading}
		class="flex-1 h-full pl-4 pr-2 text-sm font-['Rajdhani'] font-semibold uppercase tracking-wider text-brand-text bg-transparent border-none outline-none placeholder:text-brand-subtle disabled:opacity-50"
	/>

	<!-- Submit or Loading Button (Touch target size: 44px) -->
	<button 
		type="submit" 
		disabled={loading || !query.trim()}
		class="flex items-center justify-center w-12 h-12 border-l border-white/5 active:bg-brand-orange/5 text-brand-orange hover:text-brand-orange/80 transition-colors disabled:opacity-30 disabled:pointer-events-none"
	>
		{#if loading}
			<LoadingSpinner size={18} />
		{:else}
			<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.637 10.637z" />
			</svg>
		{/if}
	</button>
</form>
