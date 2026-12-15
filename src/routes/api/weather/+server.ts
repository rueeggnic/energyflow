import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getCurrentWeather } from '#lib/server/weather.ts';

function parseOptionalCoord(raw: string | null): number | undefined {
	if (raw === null || raw.trim() === '') return undefined;
	const parsed = Number(raw);
	return Number.isFinite(parsed) ? parsed : undefined;
}

export const GET: RequestHandler = async ({ url }) => {
	const lat = parseOptionalCoord(url.searchParams.get('lat'));
	const lon = parseOptionalCoord(url.searchParams.get('lon'));
	const label = url.searchParams.get('label')?.trim() || undefined;
	const location = url.searchParams.get('location')?.trim() || undefined;
	const forceRefresh = url.searchParams.get('refresh') === '1';

	const hasCoords =
		typeof lat === 'number' &&
		typeof lon === 'number' &&
		lat >= -90 &&
		lat <= 90 &&
		lon >= -180 &&
		lon <= 180;

	const weather = hasCoords
		? await getCurrentWeather({ latitude: lat, longitude: lon, label: label ?? location }, { forceRefresh })
		: await getCurrentWeather(location, { forceRefresh });

	return json(weather);
};
