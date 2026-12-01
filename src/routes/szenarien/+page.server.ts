import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { DatabaseConfigurationError, isDatabaseConfigured } from '#lib/server/db.ts';
import { deleteScenario, listScenarios } from '#lib/server/scenarios.ts';

export const load: PageServerLoad = async ({ url }) => {
	const feedbackType = url.searchParams.get('feedback');
	const feedbackName = url.searchParams.get('name');

	let bannerMessage: string | null = null;
	if (feedbackType === 'created') {
		bannerMessage = feedbackName
			? `Szenario «${feedbackName}» wurde erfolgreich in MongoDB gespeichert.`
			: 'Neues Szenario wurde erfolgreich in MongoDB gespeichert.';
	} else if (feedbackType === 'updated') {
		bannerMessage = feedbackName
			? `Änderungen an «${feedbackName}» wurden in MongoDB gespeichert.`
			: 'Szenario wurde erfolgreich aktualisiert.';
	}

	if (!isDatabaseConfigured()) {
		return {
			scenarios: [],
			dbConfigured: false,
			dbError: 'MONGODB_URI ist noch nicht gesetzt. Bitte .env anhand von .env.example anlegen.',
			bannerMessage
		};
	}

	try {
		const scenarios = await listScenarios();
		return {
			scenarios,
			dbConfigured: true,
			dbError: null,
			bannerMessage
		};
	} catch (err) {
		const message =
			err instanceof DatabaseConfigurationError
				? err.message
				: 'MongoDB ist aktuell nicht erreichbar. Bitte Verbindungsdaten in .env prüfen.';
		return {
			scenarios: [],
			dbConfigured: true,
			dbError: message,
			bannerMessage
		};
	}
};

export const actions: Actions = {
	delete: async ({ request }) => {
		const formData = await request.formData();
		const id = String(formData.get('id') ?? '').trim();

		if (!id) {
			return fail(400, {
				success: false,
				message: 'Keine gültige Szenario-ID zum Löschen übermittelt.'
			});
		}

		try {
			const deleted = await deleteScenario(id);
			if (!deleted) {
				return fail(404, {
					success: false,
					message: 'Das Szenario wurde nicht gefunden oder bereits gelöscht.'
				});
			}

			return {
				success: true,
				message: 'Szenario wurde erfolgreich aus MongoDB gelöscht.'
			};
		} catch (err) {
			const message =
				err instanceof DatabaseConfigurationError
					? err.message
					: 'Löschen in MongoDB fehlgeschlagen.';
			return fail(503, {
				success: false,
				message
			});
		}
	}
};
