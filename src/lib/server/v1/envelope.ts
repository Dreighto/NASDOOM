// NASDOOM BFF — response envelope helpers.
//
// Two envelopes (api-contract.md §1):
//   - Section<T>  — partial degradation: a whole-200 response whose sub-sections each
//     carry their own ok|degraded|error status, so one upstream being down does not 502
//     the whole surface.
//   - error envelope — { error: { code, message, detail? } } for whole-request faults.

import { json } from '@sveltejs/kit';
import type { ApiError, Section, SectionStatus } from './types';

/** Whole-request fault. Use sparingly — prefer per-section degradation. */
export function jsonError(code: string, message: string, status = 500, detail?: string): Response {
	const error: ApiError = { code, message, ...(detail ? { detail } : {}) };
	return json({ error }, { status });
}

/** Build a degradation section. */
export function section<T>(
	id: string,
	status: SectionStatus,
	data: T | null,
	error?: ApiError
): Section<T> {
	return { id, status, data, ...(error ? { error } : {}) };
}

/** Section from an upstream outcome: ok → data, otherwise error with the reason. */
export function sectionFrom<T>(
	id: string,
	ok: boolean,
	data: T | null,
	reason?: string
): Section<T> {
	return ok
		? section<T>(id, 'ok', data)
		: section<T>(id, 'error', null, {
				code: 'upstream_unreachable',
				message: reason ?? 'upstream failed'
			});
}
