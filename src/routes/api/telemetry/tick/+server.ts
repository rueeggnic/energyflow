import { json } from '@sveltejs/kit';
import { TELEMETRY_CRON_SECRET } from '$app/env/private';
import type { RequestHandler } from './$types';
import { sanitizeSiteId } from '#lib/energy/telemetry.ts';
import { DatabaseConfigurationError, isDatabaseConfigured } from '#lib/server/db.ts';
import { getDefaultSiteId, runTelemetryTick } from '#lib/server/telemetry.ts';

function isAuthorized(request: Request): boolean {
	if (!TELEMETRY_CRON_SECRET) return true;
	const authHeader = request.headers.get('authorization')?.trim();
	return authHeader === `Bearer ${TELEMETRY_CRON_SECRET}`;
}

export const POST: RequestHandler = async ({ request, url }) => {
	if (!isAuthorized(request)) {
		return json(
			{ ok: false, message: 'Nicht autorisiert.' },
			{ status: 401, headers: { 'cache-control': 'no-store' } }
		);
	}

	if (!isDatabaseConfigured()) {
		return json(
			{ ok: false, message: 'MongoDB ist nicht konfiguriert (MONGODB_URI fehlt).' },
			{ status: 503, headers: { 'cache-control': 'no-store' } }
		);
	}

	const siteId = sanitizeSiteId(url.searchParams.get('siteId'), getDefaultSiteId());
	const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';

	try {
		const result = await runTelemetryTick(siteId, { force });
		return json(result, {
			status: 200,
			headers: { 'cache-control': 'no-store' }
		});
	} catch (error) {
		const message =
			error instanceof DatabaseConfigurationError
				? error.message
				: 'Hintergrund-Tick konnte nicht in MongoDB gespeichert werden.';
		return json(
			{ ok: false, message },
			{ status: 503, headers: { 'cache-control': 'no-store' } }
		);
	}
};
