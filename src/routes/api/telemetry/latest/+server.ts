import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { sanitizeSiteId } from '#lib/energy/telemetry.ts';
import { DatabaseConfigurationError } from '#lib/server/db.ts';
import { getDefaultSiteId, getLatestTelemetry } from '#lib/server/telemetry.ts';

export const GET: RequestHandler = async ({ url }) => {
	const siteId = sanitizeSiteId(url.searchParams.get('siteId'), getDefaultSiteId());

	try {
		const latest = await getLatestTelemetry(siteId);
		return json(latest, {
			status: latest.connected || !latest.configured ? 200 : 503,
			headers: { 'cache-control': 'no-store' }
		});
	} catch (error) {
		const message =
			error instanceof DatabaseConfigurationError
				? error.message
				: 'Aktueller Telemetrie-Status konnte nicht aus MongoDB geladen werden.';
		return json(
			{
				configured: true,
				connected: false,
				siteId,
				syncedAt: new Date().toISOString(),
				sample: null,
				error: message
			},
			{ status: 503, headers: { 'cache-control': 'no-store' } }
		);
	}
};
