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
		border-radius: 8px;
		padding: 12px;
	}

	.poster img {
		width: 80px;
		height: 120px;
		object-fit: cover;
		border-radius: 4px;
		display: block;
	}

	.poster-placeholder {
		width: 80px;
		height: 120px;
		background: #1a1a1a;
		border-radius: 4px;
	}

	.info {
		flex: 1;
		padding-left: 12px;
		display: flex;
		flex-direction: column;
	}

	.title {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
		font-size: 1rem;
		color: var(--text);
	}

	.year {
		font-family: 'Space Mono', monospace;
		font-size: 0.75rem;
		color: var(--subtle);
	}

	.overview {
		font-size: 0.8rem;
		color: var(--subtle);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		margin: 0;
	}

	.actions {
		margin-top: auto;
		display: flex;
		gap: 8px;
	}

	.btn-add {
		background: var(--orange);
		color: #000;
		border: none;
		height: 28px;
		font-size: 0.75rem;
		border-radius: 4px;
		padding: 0 10px;
		cursor: pointer;
	}

	.btn-delete {
		background: transparent;
		border: 1px solid var(--pink);
		color: var(--pink);
		height: 28px;
		font-size: 0.75rem;
		border-radius: 4px;
		padding: 0 10px;
		cursor: pointer;
	}
</style>
