import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import process from 'node:process';

export const GET: RequestHandler = async () => {
	const keys = Object.keys(env);
	const details = keys.reduce((acc: any, key) => {
		const val = (env as any)[key];
		acc[key] = {
			exists: !!val,
			length: val ? val.length : 0,
			preview: val ? (val.startsWith('http') ? val : val.substring(0, 3) + '...') : ''
		};
		return acc;
	}, {});
	return json({ cwd: process.cwd(), details });
};
