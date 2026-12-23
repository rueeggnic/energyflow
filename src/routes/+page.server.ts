import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { parseAndValidateScenarioForm } from '#lib/energy/validation.ts';
import { DatabaseConfigurationError, isDatabaseConfigured } from '#lib/server/db.ts';
import { createScenario, getScenarioById } from '#lib/server/scenarios.ts';
import { getDefaultSiteId, getLiveState } from '#lib/server/telemetry.ts';
import { getCurrentWeather } from '#lib/server/weather.ts';

export const load: PageServerLoad = async ({ url }) => {
	const scenarioId = url.searchParams.get('szenario')?.trim();
	const telemetrySiteId = getDefaultSiteId();
	const dbConfigured = isDatabaseConfigured();

	if (!scenarioId) {
		let liveState = null;
		if (dbConfigured) {
			try {
				liveState = await getLiveState(telemetrySiteId);
			} catch {
				// Fallback auf lokale Defaults, falls MongoDB kurzzeitig nicht erreichbar ist
				liveState = null;
			}
		}

		const weather = liveState
			? await getCurrentWeather({
					label: liveState.location,
					latitude: liveState.latitude,
					longitude: liveState.longitude
				})
			: await getCurrentWeather();

		return {
			scenario: null,
			liveState,
			weather,
			loadError: null,
			dbConfigured,
			telemetrySiteId
		};
	}

	try {
		const scenario = await getScenarioById(scenarioId);
		const weather = await getCurrentWeather(scenario?.location);

		if (!scenario) {
			return {
				scenario: null,
				liveState: null,
				weather,
				loadError: 'Das angeforderte Szenario wurde in MongoDB nicht gefunden.',
				dbConfigured,
				telemetrySiteId
			};
		}

		return {
			scenario,
			liveState: null,
			weather,
			loadError: null,
			dbConfigured: true,
			telemetrySiteId
		};
	} catch (err) {
		const weather = await getCurrentWeather();
		const message =
			err instanceof DatabaseConfigurationError
				? err.message
				: 'Szenario konnte nicht aus MongoDB geladen werden.';
		return {
			scenario: null,
			liveState: null,
			weather,
			loadError: message,
			dbConfigured,
			telemetrySiteId
		};
	}
};

export const actions: Actions = {
	save: async ({ request }) => {
		const formData = await request.formData();
		const validation = parseAndValidateScenarioForm(formData);

		if (!validation.valid || !validation.data) {
			return fail(400, {
				success: false,
				message: 'Bitte prüfe die markierten Eingabefelder.',
				errors: validation.errors
			});
		}

		try {
			const created = await createScenario(validation.data);
			return {
				success: true,
				scenarioId: created.id,
				message: `Szenario «${created.name}» erfolgreich in MongoDB gespeichert.`
			};
		} catch (err) {
			const message =
				err instanceof DatabaseConfigurationError
					? err.message
					: 'Speichern in MongoDB fehlgeschlagen. Bitte prüfe die Datenbankverbindung.';
			return fail(503, {
				success: false,
				message,
				errors: {}
			});
		}
	}
};
