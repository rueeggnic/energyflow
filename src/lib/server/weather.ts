import { calculateSolarYieldFactor } from '#lib/energy/calculator.ts';
import {
	DEFAULT_LOCATION,
	DEFAULT_WEATHER_PROFILE,
	type GeocodingSuggestion,
	type LocationSelection,
	type WeatherIconType,
	type WeatherProfile
} from '#lib/energy/types.ts';

const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 4000;

interface CacheEntry {
	data: WeatherProfile;
	expiresAt: number;
}

const weatherCache = new Map<string, CacheEntry>();

export interface WeatherLookupTarget {
	location?: string;
	latitude?: number;
	longitude?: number;
	label?: string;
}

interface OpenMeteoForecastResponse {
	current?: {
		time?: string;
		temperature_2m?: number;
		weather_code?: number;
		cloud_cover?: number;
		is_day?: number;
		shortwave_radiation?: number;
		shortwave_radiation_instant?: number;
	};
}

interface OpenMeteoGeocodingResult {
	id: number;
	name: string;
	country?: string;
	admin1?: string;
	postcodes?: string[];
	latitude: number;
	longitude: number;
}

interface OpenMeteoGeocodingResponse {
	results?: OpenMeteoGeocodingResult[];
}

function mapWmoWeatherCode(
	code: number,
	isDay = true
): { label: string; icon: WeatherIconType } {
	if (code === 0) return { label: 'Klar', icon: isDay ? 'sun' : 'moon' };
	if (code === 1) return { label: 'Überwiegend klar', icon: isDay ? 'sun' : 'moon' };
	if (code === 2) return { label: 'Teilweise bewölkt', icon: isDay ? 'partly-cloudy' : 'cloud' };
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

function formatLocationLabel(hit: Pick<OpenMeteoGeocodingResult, 'name' | 'country'>): string {
	return hit.country ? `${hit.name}, ${hit.country}` : hit.name;
}

function isValidCoordinates(lat?: number, lon?: number): lat is number {
	return (
		typeof lat === 'number' &&
		typeof lon === 'number' &&
		Number.isFinite(lat) &&
		Number.isFinite(lon) &&
		lat >= -90 &&
		lat <= 90 &&
		lon >= -180 &&
		lon <= 180
	);
}

function createFallbackWeather(target?: LocationSelection | string): WeatherProfile {
	if (typeof target === 'object' && target !== null) {
		return {
			...DEFAULT_WEATHER_PROFILE,
			location: target.label.trim() || DEFAULT_LOCATION.label,
			latitude: target.latitude,
			longitude: target.longitude,
			source: 'fallback',
			fetchedAt: new Date().toISOString()
		};
	}

	return {
		...DEFAULT_WEATHER_PROFILE,
		location: target?.trim() || DEFAULT_WEATHER_PROFILE.location,
		source: 'fallback',
		fetchedAt: new Date().toISOString()
	};
}

async function queryOpenMeteoGeocoding(
	term: string,
	count: number
): Promise<OpenMeteoGeocodingResult[]> {
	const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
	url.searchParams.set('name', term);
	url.searchParams.set('count', String(count));
	url.searchParams.set('language', 'de');
	url.searchParams.set('format', 'json');

	const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
	if (!res.ok) {
		throw new Error(`Open-Meteo Geocoding HTTP ${res.status}`);
	}

	const payload = (await res.json()) as OpenMeteoGeocodingResponse;
	return payload.results ?? [];
}

/**
 * Sucht passende Standorte (Ortsnamen oder PLZ) über die Open-Meteo Geocoding API.
 */
export async function searchLocations(
	query: string,
	count = 5
): Promise<GeocodingSuggestion[]> {
	const cleaned = query.trim();
	if (cleaned.length < 2) {
		return [];
	}

	const safeCount = Math.min(10, Math.max(1, count));
	let rawResults = await queryOpenMeteoGeocoding(cleaned, safeCount);

	// Fallback bei zusammengesetzten Eingaben wie "Zürich, Schweiz" oder "8400 Winterthur"
	if (rawResults.length === 0 && cleaned.includes(',')) {
		const beforeComma = cleaned.split(',')[0]?.trim();
		if (beforeComma && beforeComma.length >= 2) {
			rawResults = await queryOpenMeteoGeocoding(beforeComma, safeCount);
		}
	}

	if (rawResults.length === 0) {
		const postcodeCityMatch = cleaned.match(/^(\d{4,6})\s+(.{2,})$/);
		if (postcodeCityMatch) {
			rawResults = await queryOpenMeteoGeocoding(postcodeCityMatch[2].trim(), safeCount);
			if (rawResults.length === 0) {
				rawResults = await queryOpenMeteoGeocoding(postcodeCityMatch[1], safeCount);
			}
		}
	}

	const seen = new Set<string>();
	const suggestions: GeocodingSuggestion[] = [];

	for (const hit of rawResults) {
		const label = formatLocationLabel(hit);
		const dedupeKey = `${label.toLowerCase()}|${hit.admin1?.toLowerCase() ?? ''}|${hit.latitude.toFixed(2)}|${hit.longitude.toFixed(2)}`;
		if (seen.has(dedupeKey)) continue;
		seen.add(dedupeKey);

		suggestions.push({
			id: hit.id,
			name: hit.name,
			label,
			country: hit.country,
			admin1: hit.admin1,
			postcodes: hit.postcodes,
			latitude: hit.latitude,
			longitude: hit.longitude
		});
	}

	return suggestions;
}

async function resolveCoordinates(
	target?: string | WeatherLookupTarget
): Promise<LocationSelection> {
	if (typeof target === 'object' && target !== null) {
		if (isValidCoordinates(target.latitude, target.longitude)) {
			return {
				latitude: target.latitude,
				longitude: target.longitude!,
				label: target.label?.trim() || target.location?.trim() || DEFAULT_LOCATION.label
			};
		}
		target = target.location ?? target.label;
	}

	const cleaned = typeof target === 'string' ? target.trim() : '';
	if (!cleaned) return DEFAULT_LOCATION;

	const normalized = cleaned.toLowerCase();
	if (normalized === 'zürich' || normalized === 'zurich' || normalized.startsWith('zürich,') || normalized.startsWith('zurich,')) {
		return {
			...DEFAULT_LOCATION,
			label: cleaned.includes(',') ? cleaned : DEFAULT_LOCATION.label
		};
	}

	try {
		const results = await searchLocations(cleaned, 1);
		const hit = results[0];
		if (!hit) return { ...DEFAULT_LOCATION, label: cleaned };

		return {
			latitude: hit.latitude,
			longitude: hit.longitude,
			label: hit.label
		};
	} catch {
		return { ...DEFAULT_LOCATION, label: cleaned };
	}
}

function buildCacheKey(target?: string | WeatherLookupTarget): string {
	if (typeof target === 'object' && target !== null) {
		if (isValidCoordinates(target.latitude, target.longitude)) {
			const labelPart = (target.label ?? target.location ?? '').trim().toLowerCase();
			return `coords:${target.latitude.toFixed(3)},${target.longitude!.toFixed(3)}|${labelPart}`;
		}
		return `loc:${(target.location ?? target.label ?? DEFAULT_LOCATION.label).trim().toLowerCase()}`;
	}
	return `loc:${(target?.trim() || DEFAULT_LOCATION.label).toLowerCase()}`;
}

export async function getCurrentWeather(
	target?: string | WeatherLookupTarget,
	options: { forceRefresh?: boolean } = {}
): Promise<WeatherProfile> {
	const cacheKey = buildCacheKey(target);
	const now = Date.now();

	if (!options.forceRefresh) {
		const cached = weatherCache.get(cacheKey);
		if (cached && cached.expiresAt > now) {
			return cached.data;
		}
	}

	let coords: LocationSelection = DEFAULT_LOCATION;

	try {
		coords = await resolveCoordinates(target);

		const url = new URL('https://api.open-meteo.com/v1/forecast');
		url.searchParams.set('latitude', String(coords.latitude));
		url.searchParams.set('longitude', String(coords.longitude));
		url.searchParams.set(
			'current',
			'temperature_2m,weather_code,cloud_cover,is_day,shortwave_radiation,shortwave_radiation_instant'
		);
		url.searchParams.set('timezone', 'auto');

		const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
		if (!response.ok) {
			return createFallbackWeather(coords);
		}

		const data = (await response.json()) as OpenMeteoForecastResponse;
		const current = data.current;

		if (!current || typeof current.temperature_2m !== 'number') {
			return createFallbackWeather(coords);
		}

		const isDay = typeof current.is_day === 'number' ? current.is_day === 1 : true;
		const weatherCode = typeof current.weather_code === 'number' ? current.weather_code : 3;
		const mapped = mapWmoWeatherCode(weatherCode, isDay);
		const cloudCoverPercent =
			typeof current.cloud_cover === 'number' ? Math.round(current.cloud_cover) : undefined;

		// Instantane Globalstrahlung bevorzugen; nachts zwingend 0 W/m²
		const rawRadiation =
			typeof current.shortwave_radiation_instant === 'number'
				? current.shortwave_radiation_instant
				: typeof current.shortwave_radiation === 'number'
					? current.shortwave_radiation
					: undefined;

		const solarRadiationWm2 = !isDay
			? 0
			: typeof rawRadiation === 'number' && Number.isFinite(rawRadiation)
				? Math.max(0, Math.round(rawRadiation))
				: undefined;

		const solarYieldFactor = calculateSolarYieldFactor({
			solarRadiationWm2,
			cloudCoverPercent,
			isDay
		});

		const profile: WeatherProfile = {
			location: coords.label,
			latitude: coords.latitude,
			longitude: coords.longitude,
			conditionLabel: mapped.label,
			temperatureC: Math.round(current.temperature_2m),
			icon: mapped.icon,
			weatherCode,
			cloudCoverPercent,
			solarRadiationWm2,
			isDay,
			source: 'live',
			fetchedAt: new Date().toISOString(),
			solarYieldFactor
		};

		weatherCache.set(cacheKey, {
			data: profile,
			expiresAt: now + CACHE_TTL_MS
		});

		return profile;
	} catch {
		return createFallbackWeather(coords);
	}
}
