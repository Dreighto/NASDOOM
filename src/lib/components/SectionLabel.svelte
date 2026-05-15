<script lang="ts">
	interface Props {
		text: string;
		count?: number;
	}

	let { text, count }: Props = $props();
</script>

<div class="section-label" class:has-count={count !== undefined}>
	<span class="label-text">{text}</span>
	{#if count !== undefined}
		<span class="label-count">{count}</span>
	{/if}
</div>

<style>
	.section-label {
		font-family: 'Space Mono', monospace;
		text-transform: uppercase;
		color: var(--subtle);
		font-size: 0.7rem;
		border-bottom: 1px solid var(--border);
		padding: 8px 0;
		margin: 16px 0 8px;
	}

	.has-count {
		display: flex;
		flex-direction: row;
		justify-content: space-between;
	}

	.label-count {
		color: var(--orange);
	}
</style>
