<script lang="ts">
	interface Props {
		title: string;
		year?: number;
		overview?: string;
		posterUrl?: string;
		monitored?: boolean;
		type: 'movie' | 'series';
		onAdd?: () => void;
		onDelete?: () => void;
	}

	let { title, year, overview, posterUrl, monitored, type, onAdd, onDelete }: Props = $props();
</script>

<div class="card">
	<div class="poster">
		{#if posterUrl}
			<img src={posterUrl} alt={title} />
		{:else}
			<div class="poster-placeholder"></div>
		{/if}
	</div>
	<div class="info">
		<span class="title">{title}</span>
		{#if year}
			<span class="year">{year}</span>
		{/if}
		{#if overview}
			<p class="overview">{overview}</p>
		{/if}
		<div class="actions">
			{#if onAdd}
				<button class="btn-add" onclick={onAdd}>Add</button>
			{/if}
			{#if onDelete}
				<button class="btn-delete" onclick={onDelete}>Delete</button>
			{/if}
		</div>
	</div>
</div>

<style>
	.card {
		display: flex;
		flex-direction: row;
		background: var(--tile);
		border: 1px solid var(--border);
		padding: 10px;
	}

	.poster img {
		width: 70px;
		height: 105px;
		object-fit: cover;
		display: block;
	}

	.poster-placeholder {
		width: 70px;
		height: 105px;
		background: #1a1a1a;
	}

	.info {
		flex: 1;
		padding-left: 10px;
		display: flex;
		flex-direction: column;
	}

	.title {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 700;
		font-size: 1rem;
		color: var(--text);
	}

	.year {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		color: var(--subtle);
	}

	.overview {
		font-size: 0.75rem;
		color: var(--subtle);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		margin: 4px 0 0 0;
	}

	.actions {
		margin-top: auto;
		display: flex;
		gap: 6px;
	}

	.btn-add {
		background: var(--orange);
		color: #000;
		border: none;
		height: 24px;
		font-size: 0.7rem;
		font-family: 'Space Mono', monospace;
		font-weight: 700;
		text-transform: uppercase;
		padding: 0 10px;
		cursor: pointer;
	}

	.btn-delete {
		background: transparent;
		border: 1px solid var(--pink);
		color: var(--pink);
		height: 24px;
		font-size: 0.7rem;
		font-family: 'Space Mono', monospace;
		font-weight: 700;
		text-transform: uppercase;
		padding: 0 10px;
		cursor: pointer;
	}
</style>
