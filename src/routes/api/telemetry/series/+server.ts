import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	TELEMETRY_RANGE_MS,
	floorTo5MinuteUtc,
	isValidTelemetryRange,
	sanitizeSiteId,
	type TelemetryRange
} from '#lib/energy/telemetry.ts';
import { DatabaseConfigurationError } from '#lib/server/db.ts';
import { getDefaultSiteId, getTelemetrySeries } from '#lib/server/telemetry.ts';

export const GET: RequestHandler = async ({ url }) => {
	const rawRange = url.searchParams.get('range');
	const rawInterval = url.searchParams.get('interval');
	const siteId = sanitizeSiteId(url.searchParams.get('siteId'), getDefaultSiteId());

	let range: TelemetryRange = '24h';
	if (rawRange !== null && rawRange !== '') {
		if (!isValidTelemetryRange(rawRange)) {
			return json(
				{
					error: 'Ungültiger Parameter range. Erlaubt sind 6h, 24h oder 7d.'
				},
				{ status: 400, headers: { 'cache-control': 'no-store' } }
			);
		}
		range = rawRange;
	}

	if (rawInterval !== null && rawInterval !== '' && rawInterval !== '5m') {
		return json(
			{
				error: 'Ungültiger Parameter interval. Aktuell wird nur 5m unterstützt.'
			},
			{ status: 400, headers: { 'cache-control': 'no-store' } }
		);
	}

	try {
		const series = await getTelemetrySeries(siteId, range);
		return json(series, {
			status: series.connected || !series.configured ? 200 : 503,
			headers: { 'cache-control': 'no-store' }
		});
	} catch (error) {
		const now = new Date();
		const from = floorTo5MinuteUtc(new Date(now.getTime() - TELEMETRY_RANGE_MS[range]));
		const message =
			error instanceof DatabaseConfigurationError
				? error.message
				: 'Zeitreihe konnte nicht aus MongoDB geladen werden.';
		return json(
			{
				configured: true,
				connected: false,
				siteId,
				range,
				interval: '5m',
				from: from.toISOString(),
				to: now.toISOString(),
				syncedAt: now.toISOString(),
				buckets: [],
				error: message
			},
			{ status: 503, headers: { 'cache-control': 'no-store' } }
		);
	}
};
