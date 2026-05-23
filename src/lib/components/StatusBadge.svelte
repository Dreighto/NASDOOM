<script lang="ts">
	let { status } = $props<{ status: string }>();

	const normalizedStatus = $derived(status.toLowerCase().trim());

	// Map status string to specific brand colors and neon shadows
	const config = $derived.by(() => {
		switch (normalizedStatus) {
			case 'active':
			case 'downloading':
			case 'running':
			case 'live':
				return { bg: 'rgba(255, 107, 53, 0.08)', border: 'rgba(255, 107, 53, 0.2)', color: 'var(--orange)', text: 'active' };
			case 'paused':
			case 'queued':
				return { bg: 'rgba(255, 184, 0, 0.08)', border: 'rgba(255, 184, 0, 0.2)', color: 'var(--amber)', text: status };
			case 'error':
			case 'failed':
			case 'unhealthy':
			case 'offline':
				return { bg: 'rgba(255, 45, 122, 0.08)', border: 'rgba(255, 45, 122, 0.2)', color: 'var(--pink)', text: status };
			case 'completed':
			case 'finished':
			case 'success':
			case 'healthy':
			case 'online':
				return { bg: 'rgba(61, 143, 255, 0.08)', border: 'rgba(61, 143, 255, 0.2)', color: 'var(--blue)', text: status };
			default:
				return { bg: 'rgba(58, 69, 96, 0.08)', border: 'rgba(58, 69, 96, 0.15)', color: 'var(--subtle)', text: status };
		}
	});
</script>

<span 
	class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold font-['Space_Mono'] uppercase tracking-wider border select-none transition-all duration-300"
	style="
		background: {config.bg};
		border-color: {config.border};
		color: {config.color};
		text-shadow: 0 0 6px {config.color}30;
		box-shadow: 0 0 4px {config.color}15;
	"
>
	{config.text}
</span>
