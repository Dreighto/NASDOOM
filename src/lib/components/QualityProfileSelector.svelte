<script lang="ts">
	let { 
		profiles, 
		selected, 
		onChange 
	} = $props<{ 
		profiles: Array<{ id: number; name: string }>; 
		selected: number; 
		onChange: (id: number) => void;
	}>();

	function handleSelection(e: Event) {
		const target = e.target as HTMLSelectElement;
		onChange(Number(target.value));
	}
</script>

<div class="flex flex-col gap-1.5 p-3.5 rounded-lg border bg-surface select-none" style="border-color: var(--border);">
	<label for="quality-profile-select" class="text-[11px] font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-subtle">
		Quality profile
	</label>
	
	<!-- Dropdown Container -->
	<div class="relative w-full h-11 border border-white/5 bg-tile rounded overflow-hidden select-none">
		<select 
			id="quality-profile-select"
			value={selected} 
			onchange={handleSelection}
			class="w-full h-full px-3.5 pr-10 text-xs font-bold font-['Space_Mono'] uppercase tracking-wider text-slate-300 bg-transparent border-none outline-none appearance-none cursor-pointer"
		>
			{#each profiles as profile}
				<option value={profile.id} class="bg-[#111520] text-slate-300">
					{profile.name}
				</option>
			{/each}
		</select>

		<!-- Chevron arrow indicator -->
		<div class="absolute right-3.5 top-0 bottom-0 flex items-center pointer-events-none text-slate-500">
			<svg viewBox="0 0 20 20" class="w-4 h-4" fill="currentColor">
				<path fill-rule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clip-rule="evenodd" />
			</svg>
		</div>
	</div>
</div>
