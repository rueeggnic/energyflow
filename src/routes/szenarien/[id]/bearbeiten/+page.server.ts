import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { parseAndValidateScenarioForm } from '#lib/energy/validation.ts';
import { DatabaseConfigurationError } from '#lib/server/db.ts';
import { getScenarioById, updateScenario } from '#lib/server/scenarios.ts';
import { getCurrentWeather } from '#lib/server/weather.ts';

export const load: PageServerLoad = async ({ params }) => {
	try {
		const scenario = await getScenarioById(params.id);
		if (!scenario) {
			error(404, 'Szenario wurde nicht gefunden.');
		}
		const weather = await getCurrentWeather(scenario.location);
		return { scenario, weather };
	} catch (err) {
		if (err && typeof err === 'object' && 'status' in err) {
			throw err;
		}
		const message =
			err instanceof DatabaseConfigurationError
				? err.message
				: 'MongoDB ist aktuell nicht erreichbar.';
		error(503, message);
	}
};

export const actions: Actions = {
	update: async ({ request, params }) => {
		const formData = await request.formData();
		const validation = parseAndValidateScenarioForm(formData);

		if (!validation.valid || !validation.data) {
			return fail(400, {
				success: false,
				message: 'Bitte prüfe die markierten Eingabefelder.',
				errors: validation.errors
			});
		}

		let updatedName = '';
		try {
			const updated = await updateScenario(params.id, validation.data);
			if (!updated) {
				return fail(404, {
					success: false,
					message: 'Das Szenario existiert nicht mehr in MongoDB.',
					errors: {}
				});
			}
			updatedName = updated.name;
		} catch (err) {
			const message =
				err instanceof DatabaseConfigurationError
					? err.message
					: 'Aktualisierung in MongoDB fehlgeschlagen.';
			return fail(503, {
				success: false,
				message,
				errors: {}
			});
		}

		redirect(303, `/szenarien?feedback=updated&name=${encodeURIComponent(updatedName)}`);
	}
};
