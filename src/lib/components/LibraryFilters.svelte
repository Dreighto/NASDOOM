<script lang="ts">
	let { 
		type, 
		status, 
		query, 
		onChange 
	} = $props<{ 
		type: 'movie' | 'show'; 
		status: string; 
		query: string; 
		onChange: (filters: { type: 'movie' | 'show'; status: string; query: string }) => void;
	}>();

	// Library statuses mapped to filter options
	const statuses = ['all', 'monitored', 'unmonitored', 'missing'];

	function handleTypeChange(newType: 'movie' | 'show') {
		onChange({ type: newType, status, query });
	}

	function handleStatusChange(newStatus: string) {
		onChange({ type, status: newStatus, query });
	}

	function handleQueryInput(e: Event) {
		const target = e.target as HTMLInputElement;
		onChange({ type, status, query: target.value });
	}
</script>

<div class="flex flex-col gap-3 p-3.5 rounded-lg border bg-surface/50 select-none mb-4" style="border-color: var(--border);">
	<!-- Row 1: Search & Filter Input -->
	<div class="relative w-full h-10 border border-white/5 bg-tile rounded overflow-hidden">
		<input 
			type="text" 
			value={query}
			oninput={handleQueryInput}
			placeholder="FILTER LIBRARY..."
			class="w-full h-full pl-9 pr-3 text-xs font-['Space_Mono'] font-bold uppercase tracking-wider text-slate-300 bg-transparent border-none outline-none placeholder:text-brand-subtle"
		/>
		<div class="absolute left-3 top-0 bottom-0 flex items-center pointer-events-none text-brand-subtle">
			<svg viewBox="0 0 20 20" class="w-4 h-4" fill="currentColor">
				<path fill-rule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clip-rule="evenodd" />
			</svg>
		</div>
	</div>

	<!-- Row 2: Type Switch Tabs -->
	<div class="grid grid-cols-2 gap-1 bg-[#080a0d]/60 border border-white/5 rounded p-0.5 font-['Rajdhani'] font-bold text-xs uppercase text-slate-400">
		<button 
			onclick={() => handleTypeChange('movie')}
			class="py-2 rounded transition-all select-none text-center"
			style="
				background: {type === 'movie' ? 'var(--tile)' : 'transparent'};
				color: {type === 'movie' ? 'var(--orange)' : 'var(--subtle)'};
				border: {type === 'movie' ? '1px solid var(--border)' : '1px solid transparent'};
			"
		>
			MOVIES
		</button>
		<button 
			onclick={() => handleTypeChange('show')}
			class="py-2 rounded transition-all select-none text-center"
			style="
				background: {type === 'show' ? 'var(--tile)' : 'transparent'};
				color: {type === 'show' ? 'var(--orange)' : 'var(--subtle)'};
				border: {type === 'show' ? '1px solid var(--border)' : '1px solid transparent'};
			"
		>
			TV SHOWS
		</button>
	</div>

	<!-- Row 3: Status Filter Chips (Horizontal Scrolling on Mobile) -->
	<div class="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5 select-none -mx-1 px-1">
		{#each statuses as s}
			<button 
				onclick={() => handleStatusChange(s)}
				class="px-3 py-1.5 rounded-full border text-[10px] font-bold font-['Space_Mono'] uppercase tracking-wider whitespace-nowrap active:scale-95 transition-all"
				style="
					background: {status === s ? 'rgba(255, 107, 53, 0.08)' : 'transparent'};
					border-color: {status === s ? 'var(--orange)' : 'rgba(58, 69, 96, 0.2)'};
					color: {status === s ? 'var(--orange)' : 'var(--subtle)'};
				"
			>
				{s}
			</button>
		{/each}
	</div>
</div>
