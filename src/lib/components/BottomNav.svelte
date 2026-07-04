<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';

	const tabs = [
		{
			label: 'Home',
			path: '/',
			icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`
		},
		{
			label: 'Search',
			path: '/search',
			icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`
		},
		{
			label: 'Library',
			path: '/library',
			icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`
		},
		{
			label: 'Downloads',
			path: '/downloads',
			icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`
		},
		{
			label: 'System',
			path: '/system',
			icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93l-1.41 1.41M4.93 4.93l1.41 1.41M19.07 19.07l-1.41-1.41M4.93 19.07l1.41-1.41M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>`
		},
		{
			label: 'Analytics',
			path: '/analytics',
			icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`
		}
	] as const;

	function isActive(path: string, pathname: string): boolean {
		if (path === '/') return pathname === '/';
		return pathname.startsWith(path);
	}
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- static internal tab paths -->
<nav class="bottom-nav">
	{#each tabs as tab (tab.path)}
		{@const active = isActive(tab.path, $page.url.pathname)}
		<button
			class="tab"
			class:active
			onclick={() => goto(tab.path)}
			aria-label={tab.label}
			aria-current={active ? 'page' : undefined}
		>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			<span class="icon">{@html tab.icon}</span>
			<span class="label">{tab.label}</span>
		</button>
	{/each}
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</nav>

<style>
	.bottom-nav {
		position: fixed;
		bottom: 0;
		left: 0;
		right: 0;
		display: flex;
		align-items: stretch;
		background: var(--nav);
		border-top: 1px solid var(--border);
		height: calc(56px + env(safe-area-inset-bottom));
		padding-bottom: env(safe-area-inset-bottom);
		z-index: 50;
	}

	.tab {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3px;
		background: none;
		border: none;
		cursor: pointer;
		color: var(--subtle);
		padding: 0;
		transition: color 0.15s ease;
	}

	.tab.active {
		color: var(--orange);
	}

	.icon {
		display: flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
	}

	.label {
		font-size: 10px;
		font-weight: 500;
		letter-spacing: 0.03em;
		line-height: 1;
	}
</style>
