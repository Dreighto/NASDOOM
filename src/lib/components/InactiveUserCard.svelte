<script lang="ts">
	interface Props {
		username: string;
		lastSeen?: string;
		daysSinceActive: number;
		onrevoke?: () => void;
	}

	let { username, lastSeen, daysSinceActive, onrevoke }: Props = $props();

	const severe = $derived(daysSinceActive >= 90);

	let showToast = $state(false);
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	function handleRevoke() {
		onrevoke?.();
		if (toastTimer) clearTimeout(toastTimer);
		showToast = true;
		toastTimer = setTimeout(() => {
			showToast = false;
		}, 2500);
	}
</script>

<div class="card" class:severe>
	<div class="left">
		<div class="top-row">
			<span class="username">{username}</span>
			<span class="badge">{daysSinceActive}d inactive</span>
		</div>
		{#if lastSeen}
			<span class="last-seen">{lastSeen}</span>
		{/if}
	</div>
	<button class="revoke-btn" onclick={handleRevoke} aria-label="Revoke access for {username}">
		Revoke Access
	</button>
</div>

{#if showToast}
	<div class="toast" role="status" aria-live="polite">Not implemented</div>
{/if}

<style>
	.card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: var(--tile);
		border-left: 3px solid var(--amber);
		border-radius: 8px;
		padding: 12px 16px;
		gap: 12px;
	}

	.card.severe {
		border-left-color: var(--pink);
	}

	.left {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 3px;
		overflow: hidden;
	}

	.top-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.username {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 700;
		font-size: 1rem;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.badge {
		font-family: 'Space Mono', monospace;
		font-size: 0.6rem;
		color: var(--amber);
		background: color-mix(in srgb, var(--amber) 15%, transparent);
		border-radius: 4px;
		padding: 2px 6px;
		white-space: nowrap;
		flex-shrink: 0;
	}

	.severe .badge {
		color: var(--pink);
		background: color-mix(in srgb, var(--pink) 15%, transparent);
	}

	.last-seen {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		color: var(--subtle);
	}

	.revoke-btn {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
		font-size: 0.85rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--pink);
		background: transparent;
		border: 1px solid var(--pink);
		border-radius: 6px;
		padding: 6px 14px;
		cursor: pointer;
		transition: background 0.15s ease;
		flex-shrink: 0;
	}

	.revoke-btn:hover {
		background: color-mix(in srgb, var(--pink) 12%, transparent);
	}

	.toast {
		position: fixed;
		bottom: 80px;
		left: 50%;
		transform: translateX(-50%);
		background: var(--muted);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 8px 16px;
		font-family: 'Space Mono', monospace;
		font-size: 0.75rem;
		color: var(--text);
		z-index: 999;
		pointer-events: none;
	}
</style>
