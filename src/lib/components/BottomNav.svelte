<script lang="ts">
	import { page } from '$app/stores';

	// Define navigation tabs with custom SVG paths
	const tabs = [
		{
			id: 'home',
			label: 'Home',
			path: '/',
			svg: `
				<path stroke-linecap="round" stroke-linejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
			`
		},
		{
			id: 'search',
			label: 'Search',
			path: '/search',
			svg: `
				<path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.637 10.637z" />
				<circle cx="11" cy="11" r="3" stroke="currentColor" stroke-opacity="0.3" stroke-width="1.5" />
			`
		},
		{
			id: 'library',
			label: 'Library',
			path: '/library',
			svg: `
				<path stroke-linecap="round" stroke-linejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
			`
		},
		{
			id: 'downloads',
			label: 'Get',
			path: '/downloads',
			svg: `
				<path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12l-4.5 4.5m0 0L7.5 12m4.5 4.5V3" />
			`
		},
		{
			id: 'system',
			label: 'System',
			path: '/system',
			svg: `
				<path stroke-linecap="round" stroke-linejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25m18 0A2.25 2.25 0 0018.75 3H5.25A2.25 2.25 0 003 5.25m18 0V12a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 12V5.25" />
			`
		},
		{
			id: 'analytics',
			label: 'Stats',
			path: '/analytics',
			svg: `
				<path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v5.625C7.5 19.371 6.996 19.875 6.375 19.875h-2.25A1.125 1.125 0 013 18.75v-5.625zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v10.125c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v14.625c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
			`
		}
	];

	// Derived state to get current path
	const currentPath = $derived($page.url.pathname);

	// Helper to check if tab is active
	function isTabActive(path: string) {
		if (path === '/') {
			return currentPath === '/';
		}
		return currentPath === path || currentPath.startsWith(path + '/');
	}
</script>

<nav 
	class="fixed bottom-0 left-0 right-0 z-50 flex items-center border-t transition-all duration-300 select-none"
	style="
		height: calc(3.5rem + env(safe-area-inset-bottom));
		padding-bottom: env(safe-area-inset-bottom);
		background: rgba(13, 16, 24, 0.9);
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
		border-color: var(--border);
	"
>
	<div class="grid w-full h-14 grid-cols-6 px-1">
		{#each tabs as tab}
			{@const active = isTabActive(tab.path)}
			<a 
				href={tab.path}
				class="relative flex flex-col items-center justify-center h-full transition-all duration-300 group"
				class:active
			>
				<!-- Active Line Indicator -->
				{#if active}
					<div 
						class="absolute top-0 w-8 h-[2px] bg-brand-orange rounded-full shadow-[0_0_8px_var(--orange)]"
					></div>
				{/if}

				<!-- Tab Icon -->
				<div 
					class="transition-transform duration-300 active:scale-95 group-active:scale-95"
					style="color: {active ? 'var(--orange)' : 'var(--subtle)'}; filter: {active ? 'drop-shadow(0 0 4px rgba(255, 107, 53, 0.4))' : 'none'};"
				>
					<svg 
						viewBox="0 0 24 24" 
						class="w-5 h-5 transition-colors duration-300" 
						fill="none" 
						stroke="currentColor" 
						stroke-width="1.5"
					>
						{@html tab.svg}
					</svg>
				</div>

				<!-- Tab Label -->
				<span 
					class="text-[10px] font-semibold font-['Rajdhani'] uppercase tracking-wider mt-1 transition-colors duration-300"
					style="color: {active ? 'var(--orange)' : 'var(--subtle)'};"
				>
					{tab.label}
				</span>
			</a>
		{/each}
	</div>
</nav>
