<script lang="ts">
	interface Props {
		size?: number;
		color?: string;
	}

	let { size = 24, color = 'var(--orange)' }: Props = $props();

	const stroke = $derived(Math.max(2, size * 0.1));
	const r = $derived((size - stroke) / 2);
	const circumference = $derived(2 * Math.PI * r);
	const dash = $derived(circumference * 0.75);
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 {size} {size}"
	aria-label="Loading"
	class="spinner"
>
	<circle
		cx={size / 2}
		cy={size / 2}
		r={r}
		fill="none"
		stroke={color}
		stroke-width={stroke}
		stroke-dasharray="{dash} {circumference - dash}"
		stroke-linecap="round"
	/>
</svg>

<style>
	.spinner {
		animation: spin 0.8s linear infinite;
		display: block;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
