import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateTelemetryResetPayload } from '#lib/energy/telemetry.ts';
import { DatabaseConfigurationError, isDatabaseConfigured } from '#lib/server/db.ts';
import { getDefaultSiteId, resetTelemetryForSite } from '#lib/server/telemetry.ts';

export const POST: RequestHandler = async ({ request }) => {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json(
			{
				ok: false,
				message: 'Ungültiger JSON-Request-Body.',
				errors: { body: 'JSON konnte nicht geparst werden.' }
			},
			{ status: 400, headers: { 'cache-control': 'no-store' } }
		);
	}

	const validation = validateTelemetryResetPayload(body, getDefaultSiteId());
	if (!validation.valid || !validation.data) {
		return json(
			{
				ok: false,
				message: 'Reset-Anfrage ist ungültig.',
				errors: validation.errors
			},
			{ status: 400, headers: { 'cache-control': 'no-store' } }
		);
	}

	if (!isDatabaseConfigured()) {
		return json(
			{
				ok: false,
				message: 'MongoDB ist nicht konfiguriert (MONGODB_URI fehlt).'
			},
			{ status: 503, headers: { 'cache-control': 'no-store' } }
		);
	}

	try {
		const result = await resetTelemetryForSite(validation.data);
		return json(result, {
			status: 200,
			headers: { 'cache-control': 'no-store' }
		});
	} catch (error) {
		const message =
			error instanceof DatabaseConfigurationError
				? error.message
				: 'Zurücksetzen der Telemetrie-Daten in MongoDB fehlgeschlagen.';
		return json(
			{
				ok: false,
				message
			},
			{ status: 503, headers: { 'cache-control': 'no-store' } }
		);
	}
};
