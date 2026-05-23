<script lang="ts">
	let { data = [] } = $props<{ data: Array<{ date: string; count: number }> }>();

	// Viewport dimensions
	const width = 360;
	const height = 160;

	// Margins
	const top = 15;
	const bottom = 25;
	const left = 25;
	const right = 10;

	// Graph coordinates area
	const graphWidth = width - left - right;
	const graphHeight = height - top - bottom;

	// Calculate maximum value for scaling
	const maxCount = $derived(
		data.length > 0 ? Math.max(...data.map((d: { date: string; count: number }) => d.count), 5) : 5
	);

	// Derived bars coordinates
	interface BarRect {
		x: number;
		y: number;
		w: number;
		h: number;
		count: number;
		dayLabel: string;
		fullDate: string;
	}

	const bars = $derived.by<BarRect[]>(() => {
		if (data.length === 0) return [];
		
		const numBars = data.length;
		const totalSlotWidth = graphWidth / numBars;
		const w = totalSlotWidth * 0.65; // Bar occupies 65% of its slot
		
		return data.map((item: { date: string; count: number }, i: number) => {
			const h = (item.count / maxCount) * graphHeight;
			const x = left + i * totalSlotWidth + (totalSlotWidth - w) / 2;
			const y = top + graphHeight - h;
			
			// Format day label (e.g. from "2026-05-18" get "18")
			const parts = item.date.split('-');
			const dayLabel = parts[2] || item.date;

			return {
				x,
				y,
				w,
				h,
				count: item.count,
				dayLabel,
				fullDate: item.date
			};
		});
	});

	// Gridlines calculations
	const gridLines = $derived([
		{ y: top, label: maxCount },
		{ y: top + graphHeight / 2, label: Math.round(maxCount / 2) },
		{ y: top + graphHeight, label: 0 }
	]);
</script>

<div class="flex flex-col gap-2 p-3 rounded-lg border bg-tile select-none" style="border-color: var(--border);">
	<div class="flex items-center justify-between text-[11px] font-bold font-['Rajdhani'] uppercase tracking-wider text-brand-subtle">
		<span>Plex Watch Telemetry (30 Days)</span>
		<span class="text-brand-orange font-['Space_Mono']">{data.reduce((sum: number, d: { date: string; count: number }) => sum + d.count, 0)} PLAYS</span>
	</div>

	<!-- Render Chart SVG -->
	<div class="relative w-full h-[160px]">
		{#if data.length === 0}
			<div class="absolute inset-0 flex items-center justify-center font-['Space_Mono'] text-[10px] text-brand-subtle uppercase">
				No telemetry data received
			</div>
		{:else}
			<svg 
				viewBox="0 0 {width} {height}" 
				class="w-full h-full"
			>
				<defs>
					<!-- Cyberpunk orange bar gradient -->
					<linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stop-color="var(--orange)" />
						<stop offset="100%" stop-color="#a8360d" />
					</linearGradient>
					
					<!-- Glow Filter for active bar charts -->
					<filter id="neonGlow" x="-10%" y="-10%" width="120%" height="120%">
						<feDropShadow dx="0" dy="0" stdDeviation="2.5" flood-color="var(--orange)" flood-opacity="0.4" />
					</filter>
				</defs>

				<!-- 1. Horizontal Grid lines -->
				{#each gridLines as line}
					<line 
						x1={left} 
						y1={line.y} 
						x2={width - right} 
						y2={line.y} 
						stroke="rgba(255,255,255,0.04)" 
						stroke-width="1"
					/>
					<text 
						x={left - 5} 
						y={line.y + 3} 
						fill="var(--subtle)" 
						font-family="Space Mono" 
						font-size="8" 
						text-anchor="end"
						font-weight="bold"
					>
						{line.label}
					</text>
				{/each}

				<!-- 2. Solid Bottom Axis Ground -->
				<line 
					x1={left} 
					y1={top + graphHeight} 
					x2={width - right} 
					y2={top + graphHeight} 
					stroke="rgba(255,107,53,0.12)" 
					stroke-width="1.5"
				/>

				<!-- 3. Telemetry Bars -->
				{#each bars as bar, i}
					<!-- svelte-ignore a11y_mouse_events_have_key_events -->
					<g class="group cursor-help">
						<rect 
							x={bar.x} 
							y={bar.y} 
							width={bar.w} 
							height={Math.max(bar.h, 1.5)} 
							rx="1"
							fill="url(#barGrad)"
							filter="url(#neonGlow)"
							class="transition-all duration-300 hover:brightness-125"
						>
							<title>{bar.fullDate}: {bar.count} plays</title>
						</rect>

						<!-- Tooltip Counter on Hover -->
						{#if bar.count > 0}
							<text 
								x={bar.x + bar.w / 2} 
								y={Math.max(top, bar.y - 4)} 
								fill="var(--orange)" 
								font-family="Space Mono" 
								font-size="7" 
								text-anchor="middle"
								font-weight="bold"
								class="opacity-0 group-hover:opacity-100 transition-opacity duration-200"
							>
								{bar.count}
							</text>
						{/if}

						<!-- 4. X-Axis Labels (Show every 5th label to avoid overcrowding) -->
						{#if i % 5 === 0}
							<text 
								x={bar.x + bar.w / 2} 
								y={top + graphHeight + 14} 
								fill="var(--subtle)" 
								font-family="Space Mono" 
								font-size="7" 
								text-anchor="middle"
								font-weight="bold"
							>
								{bar.dayLabel}
							</text>
						{/if}
					</g>
				{/each}
			</svg>
		{/if}
	</div>
</div>
