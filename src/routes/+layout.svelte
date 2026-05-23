<script lang="ts">
	import '../app.css';
	import NavBar from '$lib/components/NavBar.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';

	let { children } = $props();
</script>

<div class="h-[100dvh] w-full overflow-hidden flex flex-col bg-base text-brand-text app-ui">
	<!-- Fixed Top Navigation Bar -->
	<NavBar />

	<!-- Main Content Area with dynamic safe area offsets -->
	<main 
		class="flex-1 overflow-y-auto px-4 focus:outline-none"
		style="
			padding-top: calc(4rem + env(safe-area-inset-top));
			padding-bottom: calc(4.5rem + env(safe-area-inset-bottom));
		"
	>
		<div class="w-full max-w-md mx-auto h-full flex flex-col">
			{@render children()}
		</div>
	</main>

	<!-- Fixed Bottom Action Bar -->
	<BottomNav />
</div>
