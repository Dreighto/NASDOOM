<script lang="ts">
	const { title, subtitle }: { title: string; subtitle?: string } = $props();
</script>

<div class="page-header">
	<h1>{title}</h1>
	{#if subtitle}
		<p>{subtitle}</p>
	{/if}
</div>

<style>
	.page-header {
		display: flex;
		flex-direction: column;
		padding: 16px 16px 8px 16px;
	}

	h1 {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 700;
		font-size: 1.5rem;
		color: var(--text);
		margin: 0;
	}

	p {
		font-size: 0.875rem;
		color: var(--subtle);
		margin: 0;
	}
</style>
