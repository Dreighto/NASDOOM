<script lang="ts">
	let { title, subtitle = '' } = $props<{ title: string; subtitle?: string }>();
</script>

<div class="mb-6 select-none animate-[fadeIn_0.3s_ease-out]">
	<h2 class="text-2xl font-semibold tracking-wide font-['Rajdhani'] text-brand-text">
		{title}
	</h2>
	{#if subtitle}
		<p class="text-sm font-['Rajdhani'] font-medium text-brand-subtle mt-0.5">
			{subtitle}
		</p>
	{/if}
</div>

<style>
	@keyframes fadeIn {
		from { opacity: 0; transform: translateY(-4px); }
		to { opacity: 1; transform: translateY(0); }
	}
</style>
