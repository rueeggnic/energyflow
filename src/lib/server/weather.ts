import {
	DEFAULT_WEATHER_PROFILE,
	type WeatherIconType,
	type WeatherProfile
} from '#lib/energy/types.ts';

const ZURICH_COORDS = {
	latitude: 47.3769,
	longitude: 8.5417,
	label: 'Zürich, Schweiz'
};

const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 3500;

interface CacheEntry {
	data: WeatherProfile;
	expiresAt: number;
}

const weatherCache = new Map<string, CacheEntry>();

interface OpenMeteoForecastResponse {
	current?: {
		time?: string;
		temperature_2m?: number;
		weather_code?: number;
		cloud_cover?: number;
		is_day?: number;
	};
}

interface OpenMeteoGeocodingResponse {
	results?: Array<{
		name: string;
		country?: string;
		latitude: number;
		longitude: number;
	}>;
}

function mapWmoWeatherCode(code: number): { label: string; icon: WeatherIconType } {
	if (code === 0) return { label: 'Klar', icon: 'sun' };
	if (code === 1) return { label: 'Überwiegend klar', icon: 'sun' };
	if (code === 2) return { label: 'Teilweise bewölkt', icon: 'partly-cloudy' };
	if (code === 3) return { label: 'Bewölkt', icon: 'cloud' };
	if (code === 45 || code === 48) return { label: 'Nebel', icon: 'fog' };
	if (code >= 51 && code <= 57) return { label: 'Nieselregen', icon: 'rain' };
	if (code >= 61 && code <= 67) return { label: 'Regen', icon: 'rain' };
	if (code >= 71 && code <= 77) return { label: 'Schneefall', icon: 'snow' };
	if (code >= 80 && code <= 82) return { label: 'Regenschauer', icon: 'rain' };
	if (code >= 85 && code <= 86) return { label: 'Schneeschauer', icon: 'snow' };
	if (code >= 95) return { label: 'Gewitter', icon: 'storm' };
	return { label: 'Bewölkt', icon: 'cloud' };
}

function createFallbackWeather(location?: string): WeatherProfile {
	return {
		...DEFAULT_WEATHER_PROFILE,
		location: location?.trim() || DEFAULT_WEATHER_PROFILE.location,
		source: 'fallback',
		fetchedAt: new Date().toISOString()
	};
}

async function resolveCoordinates(
	location?: string
): Promise<{ latitude: number; longitude: number; label: string }> {
	const cleaned = location?.trim();
	if (!cleaned) return ZURICH_COORDS;

	const normalized = cleaned.toLowerCase();
	if (normalized.startsWith('zürich') || normalized.startsWith('zurich')) {
		return {
			...ZURICH_COORDS,
			label: cleaned
		};
	}

	// Open-Meteo Geocoding findet Ortsnamen am zuverlässigsten ohne nachgestelltes ", Schweiz"
	const searchCity = cleaned.split(',')[0]?.trim() || cleaned;

	try {
		const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
		url.searchParams.set('name', searchCity);
		url.searchParams.set('count', '1');
		url.searchParams.set('language', 'de');
		url.searchParams.set('format', 'json');

		const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
		if (!res.ok) return { ...ZURICH_COORDS, label: cleaned };

		const payload = (await res.json()) as OpenMeteoGeocodingResponse;
		const hit = payload.results?.[0];
		if (!hit) return { ...ZURICH_COORDS, label: cleaned };

		return {
			latitude: hit.latitude,
			longitude: hit.longitude,
			label: hit.country ? `${hit.name}, ${hit.country}` : hit.name
		};
	} catch {
		return { ...ZURICH_COORDS, label: cleaned };
	}
}

export async function getCurrentWeather(
	location?: string,
	options: { forceRefresh?: boolean } = {}
): Promise<WeatherProfile> {
	const cacheKey = (location?.trim() || ZURICH_COORDS.label).toLowerCase();
	const now = Date.now();

	if (!options.forceRefresh) {
		const cached = weatherCache.get(cacheKey);
		if (cached && cached.expiresAt > now) {
			return cached.data;
		}
	}

	try {
		const coords = await resolveCoordinates(location);

		const url = new URL('https://api.open-meteo.com/v1/forecast');
		url.searchParams.set('latitude', String(coords.latitude));
		url.searchParams.set('longitude', String(coords.longitude));
		url.searchParams.set('current', 'temperature_2m,weather_code,cloud_cover,is_day');
		url.searchParams.set('timezone', 'Europe/Zurich');

		const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
		if (!response.ok) {
			return createFallbackWeather(location);
		}

		const data = (await response.json()) as OpenMeteoForecastResponse;
		const current = data.current;

		if (!current || typeof current.temperature_2m !== 'number') {
			return createFallbackWeather(location);
		}

		const weatherCode = typeof current.weather_code === 'number' ? current.weather_code : 3;
		const mapped = mapWmoWeatherCode(weatherCode);

		const profile: WeatherProfile = {
			location: coords.label,
			conditionLabel: mapped.label,
			temperatureC: Math.round(current.temperature_2m),
			icon: mapped.icon,
			weatherCode,
			cloudCoverPercent:
				typeof current.cloud_cover === 'number' ? Math.round(current.cloud_cover) : undefined,
			isDay: typeof current.is_day === 'number' ? current.is_day === 1 : true,
			source: 'live',
			fetchedAt: new Date().toISOString(),
			// Bewusst unverändert gemäss Projektplan: wetterbasiertes PV-Leistungsmodell folgt später
			solarYieldFactor: DEFAULT_WEATHER_PROFILE.solarYieldFactor
		};

		weatherCache.set(cacheKey, {
			data: profile,
			expiresAt: now + CACHE_TTL_MS
		});

		return profile;
	} catch {
		return createFallbackWeather(location);
	}
}
