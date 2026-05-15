<script lang="ts">
	let {
		type = $bindable('movie'),
		status = $bindable('all'),
		query = $bindable(''),
		onchange
	}: {
		type?: 'movie' | 'series';
		status?: 'all' | 'monitored' | 'unmonitored';
		query?: string;
		onchange?: () => void;
	} = $props();

	function setType(t: 'movie' | 'series') {
		type = t;
		onchange?.();
	}

	function setStatus(s: 'all' | 'monitored' | 'unmonitored') {
		status = s;
		onchange?.();
	}
</script>

<div class="library-filters">
	<div class="pill-row">
		<button class="pill" class:active={type === 'movie'} onclick={() => setType('movie')}>
			Movies
		</button>
		<button class="pill" class:active={type === 'series'} onclick={() => setType('series')}>
			TV Shows
		</button>
	</div>

	<div class="pill-row">
		<div class="status-pills">
			<button class="pill" class:active={status === 'all'} onclick={() => setStatus('all')}>
				All
			</button>
			<button class="pill" class:active={status === 'monitored'} onclick={() => setStatus('monitored')}>
				Monitored
			</button>
			<button class="pill" class:active={status === 'unmonitored'} onclick={() => setStatus('unmonitored')}>
				Unmonitored
			</button>
		</div>
		<input
			type="text"
			class="search"
			bind:value={query}
			placeholder="Search..."
			oninput={() => onchange?.()}
		/>
	</div>
</div>

<style>
	.library-filters {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.pill-row {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.status-pills {
		display: flex;
		gap: 6px;
		flex: 1;
	}

	.pill {
		background: var(--tile);
		color: var(--subtle);
		font-family: Rajdhani, sans-serif;
		font-weight: 600;
		font-size: 0.9rem;
		padding: 6px 14px;
		border-radius: 9999px;
		border: none;
		cursor: pointer;
		transition: background 0.15s, color 0.15s;
	}

	.pill:hover:not(.active) {
		background: var(--muted);
		color: var(--text);
	}

	.pill.active {
		background: var(--orange);
		color: var(--base);
	}

	.search {
		background: var(--muted);
		border: 1px solid var(--border);
		color: var(--text);
		font-family: Rajdhani, sans-serif;
		font-size: 1rem;
		padding: 6px 14px;
		border-radius: 9999px;
		outline: none;
		min-width: 180px;
	}

	.search::placeholder {
		color: var(--subtle);
	}
</style>
