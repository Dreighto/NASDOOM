<script lang="ts">
	interface Props {
		season: number;
		episode: number;
		title: string;
		airDate?: string;
		hasFile: boolean;
		monitored: boolean;
	}

	let { season, episode, title, airDate, hasFile, monitored }: Props = $props();

	const code = $derived(
		`S${season.toString().padStart(2, '0')}E${episode.toString().padStart(2, '0')}`
	);
</script>

<div class="row">
	<span class="code">{code}</span>
	<span class="title">{title}</span>
	<div class="icons">
		<svg
			width="16"
			height="16"
			viewBox="0 0 16 16"
			fill="none"
			style="color: {hasFile ? '#00ff88' : 'var(--subtle)'}"
			aria-label={hasFile ? 'File exists' : 'No file'}
		>
			<path
				d="M2.5 8.5L6 12L13.5 4"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
		<svg
			width="16"
			height="16"
			viewBox="0 0 16 16"
			fill="none"
			style="color: {monitored ? 'var(--orange)' : 'var(--subtle)'}"
			aria-label={monitored ? 'Monitored' : 'Unmonitored'}
		>
			<path
				d="M1 8C1 8 3.5 3 8 3C12.5 3 15 8 15 8C15 8 12.5 13 8 13C3.5 13 1 8 1 8Z"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
			<circle cx="8" cy="8" r="2" stroke="currentColor" stroke-width="1.5" />
		</svg>
	</div>
</div>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 12px;
		border-bottom: 1px solid var(--border);
	}

	.code {
		font-family: 'Space Mono', monospace;
		color: var(--orange);
		font-size: 0.8rem;
		min-width: 52px;
		flex-shrink: 0;
	}

	.title {
		font-family: Rajdhani, sans-serif;
		color: var(--text);
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.icons {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
	}
</style>
