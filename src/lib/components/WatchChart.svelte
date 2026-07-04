<script lang="ts">
	interface Props {
		data: Array<{ date: string; count: number }>;
	}

	let { data }: Props = $props();

	const maxCount = $derived(Math.max(...data.map((d) => d.count), 1));
	const n = $derived(data.length);

	function fmtDate(date: string): string {
		return date.length >= 5 ? date.slice(-5) : date;
	}
</script>

<div class="chart">
	<div class="bars-area">
		{#if n > 0}
			<svg
				viewBox="0 0 {n * 10} 100"
				preserveAspectRatio="none"
				width="100%"
				height="100%"
				aria-hidden="true"
			>
				{#each data as bar, i (bar.date)}
					{@const h = (bar.count / maxCount) * 100}
					<rect
						x={i * 10 + 1}
						y={h > 0 ? 100 - h : 99}
						width={8}
						height={h > 0 ? h : 1}
						fill="var(--orange)"
						opacity={bar.count === 0 ? 0.12 : 1}
					/>
				{/each}
			</svg>
		{/if}
	</div>
	<div class="labels-area">
		{#each data as bar, i (bar.date)}
			{#if i % 5 === 0}
				<span class="label" style="left: {n > 1 ? (i / (n - 1)) * 100 : 50}%">
					{fmtDate(bar.date)}
				</span>
			{/if}
		{/each}
	</div>
</div>

<style>
	.chart {
		width: 100%;
		height: 160px;
		background: var(--tile);
		border: 1px solid var(--border);
		padding: 12px;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.bars-area {
		flex: 1;
		min-height: 0;
	}

	.labels-area {
		position: relative;
		height: 16px;
		flex-shrink: 0;
	}

	.label {
		position: absolute;
		transform: translateX(-50%);
		font-family: 'Space Mono', monospace;
		font-size: 9px;
		color: var(--subtle);
		white-space: nowrap;
		line-height: 1;
	}
</style>
