<script lang="ts">
	let {
		placeholder = 'Search movies or shows...',
		value = $bindable(''),
		loading = false,
		onsearch
	}: {
		placeholder?: string;
		value?: string;
		loading?: boolean;
		onsearch?: (query: string) => void;
	} = $props();

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && value.trim()) {
			onsearch?.(value.trim());
		}
	}

	function handleClick() {
		if (value.trim()) {
			onsearch?.(value.trim());
		}
	}
</script>

<div class="search-input">
	<input
		type="text"
		bind:value
		{placeholder}
		onkeydown={handleKeydown}
	/>
	<button onclick={handleClick}>
		{#if loading}
			<div class="spinner"></div>
		{:else}
			Search
		{/if}
	</button>
</div>

<style>
	.search-input {
		display: flex;
		width: 100%;
	}

	input {
		flex: 1;
		background: var(--muted);
		border: 1px solid var(--border);
		border-right: none;
		color: var(--text);
		font-family: Rajdhani, sans-serif;
		font-size: 1rem;
		padding: 10px 14px;
		border-radius: 8px 0 0 8px;
		outline: none;
	}

	button {
		background: var(--orange);
		color: #000;
		font-family: Rajdhani, sans-serif;
		font-weight: 700;
		font-size: 1rem;
		padding: 10px 18px;
		border-radius: 0 8px 8px 0;
		border: none;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.spinner {
		width: 16px;
		height: 16px;
		border: 2px solid rgba(0, 0, 0, 0.3);
		border-top-color: #000;
		border-radius: 50%;
		animation: spin 0.6s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
