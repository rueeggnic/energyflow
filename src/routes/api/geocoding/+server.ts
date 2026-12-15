import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchLocations } from '#lib/server/weather.ts';

export const GET: RequestHandler = async ({ url }) => {
	const query = url.searchParams.get('q')?.trim() ?? '';
	if (query.length < 2) {
		return json({ results: [] });
	}

	if (query.length > 80) {
		return json({ results: [], error: 'Suchbegriff ist zu lang.' }, { status: 400 });
	}

	try {
		const results = await searchLocations(query, 5);
		return json({ results });
	} catch {
		return json(
			{
				results: [],
				error: 'Standortsuche aktuell nicht erreichbar. Bitte später erneut versuchen.'
			},
			{ status: 502 }
		);
	}
};
