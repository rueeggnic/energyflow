import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { pingDatabase } from '#lib/server/db.ts';

export const GET: RequestHandler = async () => {
	const database = await pingDatabase();

	return json(
		{
			app: 'Entraik – Smart Energy Cockpit',
			status: database.connected ? 'ok' : 'degraded',
			timestamp: new Date().toISOString(),
			database
		},
		{
			status: database.connected || !database.configured ? 200 : 503
		}
	);
};
