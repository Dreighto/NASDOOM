<script lang="ts">
	import '../app.css';
	import { onMount, onDestroy } from 'svelte';
	import { page } from '$app/stores';
	import { fade } from 'svelte/transition';
	import favicon from '$lib/assets/favicon.svg';
	import NavBar from '$lib/components/NavBar.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import { startPolling, stopPolling } from '$lib/stores/downloads';
	import { startHealthPolling, stopHealthPolling } from '$lib/stores/system';

	let { children } = $props();

	onMount(() => {
		if ('serviceWorker' in navigator) {
			navigator.serviceWorker.register('/sw.js');
		}
		startPolling();
		startHealthPolling();
	});

	onDestroy(() => {
		stopPolling();
		stopHealthPolling();
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<NavBar />

<main class="console-viewport">
	{#key $page.url.pathname}
		<div in:fade={{ duration: 150 }} out:fade={{ duration: 150 }} class="page-transition-wrapper">
			{@render children()}
		</div>
	{/key}
</main>

<BottomNav />

<style>
	.console-viewport {
		min-height: 100dvh;
		padding-top: calc(48px + env(safe-area-inset-top)); /* NavBar height */
		padding-bottom: calc(56px + env(safe-area-inset-bottom)); /* BottomNav height */
		display: grid;
	}

	.page-transition-wrapper {
		grid-area: 1 / 1;
		width: 100%;
		display: flex;
		flex-direction: column;
	}
</style>
