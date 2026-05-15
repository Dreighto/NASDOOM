<script lang="ts">
	import type { QualityProfile } from '$lib/api/sonarr.js';
	import SectionLabel from '$lib/components/SectionLabel.svelte';

	let { profiles, selected = $bindable(null), onchange }: {
		profiles: QualityProfile[];
		selected?: number | null;
		onchange?: (id: number) => void;
	} = $props();

	function handleChange(e: Event & { currentTarget: HTMLSelectElement }) {
		const id = Number(e.currentTarget.value);
		selected = id;
		onchange?.(id);
	}
</script>

<SectionLabel text="Quality Profile" />
<select
	bind:value={selected}
	onchange={handleChange}
	style="background: var(--tile); border: 1px solid var(--border); color: var(--text); font-family: Rajdhani, sans-serif; font-weight: 500; padding: 8px 12px; border-radius: 6px; width: 100%; appearance: none;"
>
	<option value={null}>Select a profile...</option>
	{#each profiles as p}
		<option value={p.id}>{p.name}</option>
	{/each}
</select>
