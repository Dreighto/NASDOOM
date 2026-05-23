<script lang="ts">
	import LoadingSpinner from './LoadingSpinner.svelte';

	let { 
		username, 
		lastSeen, 
		onRevoke 
	} = $props<{ 
		username: string; 
		lastSeen: Date; 
		onRevoke: () => Promise<void> | void; 
	}>();

	let revoking = $state(false);

	// Format last seen date helper
	const lastSeenStr = $derived.by(() => {
		const d = new Date(lastSeen);
		if (isNaN(d.getTime())) return 'NEVER';
		return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
	});

	async function handleRevoke() {
		if (revoking) return;
		revoking = true;
		try {
			await onRevoke();
		} finally {
			revoking = false;
		}
	}
</script>

<div 
	class="flex items-center justify-between gap-4 p-3.5 rounded-lg border bg-surface relative select-none transition-all duration-300"
	style="
		border-color: var(--pink);
		box-shadow: 0 0 6px rgba(255, 45, 122, 0.05);
	"
>
	<!-- Flagged left warning border -->
	<div class="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-lg bg-brand-pink shadow-[0_0_6px_var(--pink)]"></div>

	<!-- Meta -->
	<div class="flex flex-col pl-1.5 min-w-0">
		<h4 class="text-xs font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-text truncate leading-tight">
			{username}
		</h4>
		<span class="text-[9px] font-semibold font-['Space_Mono'] text-brand-pink mt-1 uppercase">
			INACTIVE: SINCE {lastSeenStr}
		</span>
	</div>

	<!-- Revoke Trigger (Touch target: 44px) -->
	<button 
		onclick={handleRevoke}
		disabled={revoking}
		class="flex items-center gap-1.5 px-3 h-10 rounded border font-['Rajdhani'] font-bold text-[10px] uppercase tracking-wider active:scale-95 transition-all select-none disabled:pointer-events-none bg-brand-pink/5"
		style="
			border-color: rgba(255, 45, 122, 0.25);
			color: var(--pink);
		"
	>
		{#if revoking}
			<LoadingSpinner size={12} color="var(--pink)" />
			<span>REVOKING</span>
		{:else}
			<svg viewBox="0 0 20 20" class="w-3.5 h-3.5 text-brand-pink" fill="currentColor">
				<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM6.75 9.25a.75.75 0 000 1.5h6.5a.75.75 0 000-1.5h-6.5z" clip-rule="evenodd" />
			</svg>
			<span>REVOKE</span>
		{/if}
	</button>
</div>
