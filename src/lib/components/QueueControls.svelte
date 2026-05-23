<script lang="ts">
	let { 
		onPause, 
		onResume, 
		source, 
		onSourceChange 
	} = $props<{ 
		onPause: () => void; 
		onResume: () => void; 
		source: 'sabnzbd' | 'nzbget' | 'all'; 
		onSourceChange: (s: 'sabnzbd' | 'nzbget' | 'all') => void;
	}>();
</script>

<div class="flex flex-col gap-3 p-3.5 rounded-lg border bg-surface select-none" style="border-color: var(--border);">
	<!-- Controls Header Row -->
	<div class="flex items-center justify-between gap-3">
		<span class="text-xs font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-subtle">
			Master Queue Controls
		</span>
		
		<!-- Pause/Resume Button Row (Touch targets >= 44px) -->
		<div class="flex items-center gap-2">
			<!-- Pause Button -->
			<button 
				onclick={onPause}
				class="flex items-center justify-center w-11 h-11 rounded border border-brand-pink/20 hover:border-brand-pink/40 active:scale-95 text-brand-pink transition-all bg-brand-pink/5"
				title="Pause Queue"
			>
				<svg viewBox="0 0 24 24" class="w-5 h-5" fill="currentColor">
					<path fill-rule="evenodd" d="M6.75 5.25a.75.75 0 01.75.75v12a.75.75 0 01-1.5 0V6a.75.75 0 01.75-.75zM17.25 5.25a.75.75 0 01.75.75v12a.75.75 0 01-1.5 0V6a.75.75 0 01.75-.75z" clip-rule="evenodd" />
				</svg>
			</button>

			<!-- Resume Button -->
			<button 
				onclick={onResume}
				class="flex items-center justify-center w-11 h-11 rounded border border-brand-orange/20 hover:border-brand-orange/40 active:scale-95 text-brand-orange transition-all bg-brand-orange/5"
				title="Resume Queue"
			>
				<svg viewBox="0 0 24 24" class="w-5 h-5" fill="currentColor">
					<path fill-rule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clip-rule="evenodd" />
				</svg>
			</button>
		</div>
	</div>

	<!-- Source Selection Tab Filter -->
	<div class="grid grid-cols-3 gap-1 bg-[#080a0d]/60 border border-white/5 rounded p-0.5 font-['Rajdhani'] font-bold text-xs uppercase text-slate-400">
		<button 
			onclick={() => onSourceChange('all')}
			class="py-2.5 rounded transition-all select-none text-center"
			style="
				background: {source === 'all' ? 'var(--tile)' : 'transparent'};
				color: {source === 'all' ? 'var(--orange)' : 'var(--subtle)'};
				border: {source === 'all' ? '1px solid var(--border)' : '1px solid transparent'};
			"
		>
			ALL CLIENTS
		</button>
		<button 
			onclick={() => onSourceChange('sabnzbd')}
			class="py-2.5 rounded transition-all select-none text-center"
			style="
				background: {source === 'sabnzbd' ? 'var(--tile)' : 'transparent'};
				color: {source === 'sabnzbd' ? 'var(--orange)' : 'var(--subtle)'};
				border: {source === 'sabnzbd' ? '1px solid var(--border)' : '1px solid transparent'};
			"
		>
			SABNZBD
		</button>
		<button 
			onclick={() => onSourceChange('nzbget')}
			class="py-2.5 rounded transition-all select-none text-center"
			style="
				background: {source === 'nzbget' ? 'var(--tile)' : 'transparent'};
				color: {source === 'nzbget' ? 'var(--orange)' : 'var(--subtle)'};
				border: {source === 'nzbget' ? '1px solid var(--border)' : '1px solid transparent'};
			"
		>
			NZBGET
		</button>
	</div>
</div>
