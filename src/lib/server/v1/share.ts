// NASDOOM BFF — SHARE: manage the friends' file portal (Filebrowser at files.logueos.xyz).
//
// The portal is Filebrowser scoped to /Transfer; friends default to download-only accounts,
// with an opt-in upload flag (Filebrowser's Perm.Create bit — confirmed in the upstream
// resource.go handler as the sole gate on POST-new-file; overwriting an *existing* file
// additionally needs Perm.Modify, which stays false either way, so upload-capable friends still
// can't clobber or delete what's already there, browse outside /Transfer, rename, or share).
// This module drives Filebrowser's admin API (via a dedicated `nasdoom` service account) so the
// app can add/remove friends and curate the shared folder without SSH.

import { FILEBROWSER_URL, FILEBROWSER_USER, FILEBROWSER_PASS } from '$env/static/private';

const SHARE_FOLDER = 'Transfer'; // filebrowser path (relative to /srv) friends are scoped to
const RESERVED = new Set(['admin', 'nasdoom']); // never treat these as "friends"

let cached: { token: string; ts: number } | null = null;
async function token(): Promise<string> {
	if (cached && Date.now() - cached.ts < 25 * 60 * 1000) return cached.token;
	const r = await fetch(`${FILEBROWSER_URL}/api/login`, {
		method: 'POST',
		body: JSON.stringify({ username: FILEBROWSER_USER, password: FILEBROWSER_PASS, recaptcha: '' }),
		signal: AbortSignal.timeout(8000) // never let a hung filebrowser pin a request handler
	});
	if (!r.ok) throw new Error('filebrowser_login_failed');
	const t = (await r.text()).trim();
	cached = { token: t, ts: Date.now() };
	return t;
}
async function fb(path: string, init: RequestInit = {}): Promise<Response> {
	const t = await token();
	return fetch(`${FILEBROWSER_URL}${path}`, {
		...init,
		headers: { ...(init.headers || {}), 'X-Auth': t },
		signal: AbortSignal.timeout(8000)
	});
}

type FBUser = { id: number; username: string; scope: string; perm?: { admin?: boolean } };
async function users(): Promise<FBUser[]> {
	const r = await fb('/api/users');
	return r.ok ? ((await r.json()) as FBUser[]) : [];
}

export interface Friend {
	id: number;
	name: string;
}
export async function listFriends(): Promise<Friend[]> {
	return (await users())
		.filter((u) => !RESERVED.has(u.username) && !u.perm?.admin)
		.map((u) => ({ id: u.id, name: u.username }));
}

const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '') || 'friend';
function genPassword(): string {
	const a = 'abcdefghjkmnpqrstuvwxyz23456789'; // no ambiguous chars (easy to type)
	const pick = (n: number) =>
		Array.from({ length: n }, () => a[Math.floor(Math.random() * a.length)]).join('');
	return `${pick(4)}-${pick(4)}-${pick(4)}`; // 14 chars — meets the 12-min policy, still easy to type
}

export async function addFriend(
	rawName: string,
	upload = false
): Promise<{ username: string; password: string } | { error: string }> {
	const name = (rawName || '').trim();
	if (!name) return { error: 'name_required' };
	const taken = new Set((await users()).map((u) => u.username));
	let username = slug(name);
	let i = 1;
	while (taken.has(username)) username = `${slug(name)}${++i}`;
	const password = genPassword();
	const data = {
		username,
		password,
		scope: `/${SHARE_FOLDER}`,
		locale: 'en',
		viewMode: 'list',
		singleClick: false,
		perm: {
			admin: false,
			execute: false,
			create: upload, // opt-in: can drop new files into /Transfer
			rename: false,
			modify: false, // stays false even with upload=true — can't overwrite existing files
			delete: false,
			share: false,
			download: true
		},
		commands: [],
		sorting: { by: 'name', asc: true },
		rules: [],
		lockPassword: false,
		hideDotfiles: true
	};
	const r = await fb('/api/users', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		// v2.63 re-auths user-management with the requester's (service admin) current password
		body: JSON.stringify({ what: 'user', which: [], current_password: FILEBROWSER_PASS, data })
	});
	if (!r.ok) return { error: `create_failed_${r.status}` };
	return { username, password };
}

export async function removeFriend(id: number): Promise<{ ok: boolean; error?: string }> {
	// never delete admin / the service account
	const target = (await users()).find((u) => u.id === id);
	if (!target) return { ok: false, error: 'not_found' };
	if (RESERVED.has(target.username) || target.perm?.admin) return { ok: false, error: 'protected' };
	const r = await fb(`/api/users/${id}`, {
		method: 'DELETE',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ what: 'user', which: [], current_password: FILEBROWSER_PASS })
	});
	return { ok: r.ok, error: r.ok ? undefined : `delete_failed_${r.status}` };
}

export interface SharedItem {
	name: string;
	size: number;
	isDir: boolean;
	modified?: string;
}
export async function listShared(): Promise<SharedItem[]> {
	const r = await fb(`/api/resources/${encodeURIComponent(SHARE_FOLDER)}`);
	if (!r.ok) return [];
	const d = (await r.json()) as { items?: Array<Record<string, unknown>> };
	return (d.items || []).map((i) => ({
		name: String(i.name ?? ''),
		size: Number(i.size ?? 0),
		isDir: Boolean(i.isDir),
		modified: i.modified ? String(i.modified) : undefined
	}));
}

export async function removeShared(name: string): Promise<{ ok: boolean; error?: string }> {
	if (!name || name.includes('/') || name.includes('..')) return { ok: false, error: 'bad_name' };
	const r = await fb(
		`/api/resources/${encodeURIComponent(SHARE_FOLDER)}/${encodeURIComponent(name)}`,
		{
			method: 'DELETE'
		}
	);
	return { ok: r.ok, error: r.ok ? undefined : `delete_failed_${r.status}` };
}
