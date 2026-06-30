// GET /v1/health — the BFF harness proof + the CONTROL health rollup.
//
// Pings each of the eight upstreams in parallel and returns a normalized health rollup.
// Upstream-unreachable is the COMMON tailnet case (C7): a service being down returns
// reachable:false for that row, never a 500 for the whole call. Logic lives in health.ts
// so CONTROL reuses it.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getHealth } from '$lib/server/v1/health';

export const GET: RequestHandler = async () => json(await getHealth());
