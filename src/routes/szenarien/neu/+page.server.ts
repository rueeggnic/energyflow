import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { parseAndValidateScenarioForm } from '#lib/energy/validation.ts';
import { DatabaseConfigurationError, isDatabaseConfigured } from '#lib/server/db.ts';
import { createScenario } from '#lib/server/scenarios.ts';
import { getCurrentWeather } from '#lib/server/weather.ts';

export const load: PageServerLoad = async () => {
	const weather = await getCurrentWeather();
	return {
		weather,
		dbConfigured: isDatabaseConfigured()
	};
};

export const actions: Actions = {
	create: async ({ request }) => {
		const formData = await request.formData();
		const validation = parseAndValidateScenarioForm(formData);

		if (!validation.valid || !validation.data) {
			return fail(400, {
				success: false,
				message: 'Bitte prüfe die markierten Eingabefelder.',
				errors: validation.errors
			});
		}

		let createdName = '';
		try {
			const created = await createScenario(validation.data);
			createdName = created.name;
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

		redirect(303, `/szenarien?feedback=created&name=${encodeURIComponent(createdName)}`);
	}
};
