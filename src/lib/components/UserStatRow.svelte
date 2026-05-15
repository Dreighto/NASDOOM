<script lang="ts">
	interface Props {
		username: string;
		playCount: number;
		lastSeen?: string;
		thumb?: string;
	}

	let { username, playCount, lastSeen, thumb }: Props = $props();

	const initials = $derived(username.slice(0, 2).toUpperCase());
</script>

<div class="row">
	<div class="avatar">
		{#if thumb}
			<img src={thumb} alt={username} />
		{:else}
			<span class="initials">{initials}</span>
		{/if}
	</div>
	<div class="info">
		<span class="username">{username}</span>
		{#if lastSeen}
			<span class="last-seen">{lastSeen}</span>
		{/if}
	</div>
	<span class="play-count">{playCount}</span>
</div>

<style>
	.row {
		padding: 10px 12px;
		border-bottom: 1px solid var(--border);
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		overflow: hidden;
		flex-shrink: 0;
		background: var(--muted);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.avatar img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.initials {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
		font-size: 0.75rem;
		color: var(--text);
	}

	.info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		overflow: hidden;
	}

	.username {
		font-family: 'Rajdhani', sans-serif;
		font-weight: 600;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.last-seen {
		font-family: 'Space Mono', monospace;
		font-size: 0.65rem;
		color: var(--subtle);
	}

	.play-count {
		font-family: 'Space Mono', monospace;
		color: var(--orange);
		flex-shrink: 0;
	}
</style>
