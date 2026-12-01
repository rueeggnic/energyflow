import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getCurrentWeather } from '#lib/server/weather.ts';

export const GET: RequestHandler = async ({ url }) => {
	const location = url.searchParams.get('location') ?? undefined;
	const forceRefresh = url.searchParams.get('refresh') === '1';

	const weather = await getCurrentWeather(location, { forceRefresh });
	return json(weather);
};
