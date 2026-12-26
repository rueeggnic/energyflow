import {
	CONFIG_LIMITS,
	CONSUMER_CATALOG,
	DEFAULT_EV_CHARGING_WINDOW,
	type BatteryMode,
	type EnergyFlowSummary,
	type EnergySystemConfig,
	type GridMode
} from '#lib/energy/types.ts';

export type SeasonKey = 'winter' | 'spring' | 'summer' | 'autumn';
export type WeatherDayType = 'sunny' | 'partly_cloudy' | 'cloudy';

export interface WeatherDayDefinition {
	key: WeatherDayType;
	label: string;
	shortLabel: string;
	description: string;
}

export const WEATHER_DAY_OPTIONS: readonly WeatherDayDefinition[] = [
	{
		key: 'sunny',
		label: 'Sonnig',
		shortLabel: 'Sonniger Tag',
		description: 'Klarer Himmel · 100 % saisonaler Solarertrag'
	},
	{
		key: 'partly_cloudy',
		label: 'Wechselhaft',
		shortLabel: 'Wechselhafter Tag',
		description: 'Sonne-Wolken-Mix · ca. 60 % Ertrag mit Wolkenzügen'
	},
	{
		key: 'cloudy',
		label: 'Bewölkt',
		shortLabel: 'Bewölkter Tag',
		description: 'Geschlossene Wolkendecke · ca. 25 % Diffuslicht-Ertrag'
	}
] as const;

export function getWeatherDayDefinition(weatherDay: WeatherDayType): WeatherDayDefinition {
	return WEATHER_DAY_OPTIONS.find((item) => item.key === weatherDay) ?? WEATHER_DAY_OPTIONS[0];
}

export interface SeasonDefinition {
	key: SeasonKey;
	label: string;
	subtitle: string;
	sunriseHour: number;
	sunsetHour: number;
	peakYieldFactor: number;
	lightWindows: readonly (readonly [number, number])[];
}

export const SEASONS: readonly SeasonDefinition[] = [
	{
		key: 'winter',
		label: 'Winter',
		subtitle: 'Kurze Tage · tiefer Sonnenstand',
		sunriseHour: 8.25,
		sunsetHour: 16.75,
		peakYieldFactor: 0.34,
		lightWindows: [
			[6.5, 8.25],
			[16.75, 22.5]
		]
	},
	{
		key: 'spring',
		label: 'Frühling',
		subtitle: 'Ausgewogene Tage · steigender Ertrag',
		sunriseHour: 6.5,
		sunsetHour: 20.0,
		peakYieldFactor: 0.68,
		lightWindows: [[20.0, 22.5]]
	},
	{
		key: 'summer',
		label: 'Sommer',
		subtitle: 'Lange Sonnentage · maximaler Ertrag',
		sunriseHour: 5.5,
		sunsetHour: 21.25,
		peakYieldFactor: 0.85,
		lightWindows: [[21.25, 23.0]]
	},
	{
		key: 'autumn',
		label: 'Herbst',
		subtitle: 'Kürzere Tage · mittlerer Ertrag',
		sunriseHour: 7.5,
		sunsetHour: 18.5,
		peakYieldFactor: 0.52,
		lightWindows: [
			[6.5, 7.5],
			[18.5, 22.5]
		]
	}
] as const;

export const CONSUMER_TIME_WINDOWS = {
	cookingLunch: { startHour: 12.0, endHour: 12.75, label: '12:00–12:45' },
	cookingDinner: { startHour: 18.0, endHour: 19.0, label: '18:00–19:00' },
	washingMachine: { startHour: 13.0, endHour: 15.0, label: '13:00–15:00' }
} as const;

export interface SeasonalChartPoint {
	hour: number;
	label: string;
	solarKw: number;
	houseConsumptionKw: number;
	consumptionTotalKw: number;
	evChargerKw: number;
	batteryKwh: number;
	batteryPowerKw: number;
	batteryMode: BatteryMode;
	gridKw: number;
}

export interface SeasonalDaySimulation {
	season: SeasonDefinition;
	weatherDay: WeatherDayType;
	points: SeasonalChartPoint[];
	totals: {
		solarKwh: number;
		consumptionKwh: number;
		gridImportKwh: number;
		gridExportKwh: number;
		autarkyPercent: number;
		peakSolarKw: number;
		peakConsumptionKw: number;
	};
}

const STEP_MINUTES = 15;
const STEP_HOURS = STEP_MINUTES / 60; // 0.25 h
const STEPS_PER_DAY = Math.round(24 / STEP_HOURS); // 96 Intervalle

const LIGHT_POWER_KW = CONSUMER_CATALOG.find((c) => c.key === 'light')?.powerKw ?? 0.3;
const COOKING_POWER_KW = CONSUMER_CATALOG.find((c) => c.key === 'cooking')?.powerKw ?? 2.2;
const WASHING_POWER_KW = CONSUMER_CATALOG.find((c) => c.key === 'washingMachine')?.powerKw ?? 1.8;

function round1(value: number): number {
	const rounded = Math.round(value * 10) / 10;
	return Object.is(rounded, -0) ? 0 : rounded;
}

function round2(value: number): number {
	const rounded = Math.round(value * 100) / 100;
	return Object.is(rounded, -0) ? 0 : rounded;
}

function round3(value: number): number {
	const rounded = Math.round(value * 1000) / 1000;
	return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatHourLabel(hour: number): string {
	const totalMinutes = Math.round(hour * 60);
	const clamped = Math.min(24 * 60, Math.max(0, totalMinutes));
	const hh = Math.floor(clamped / 60);
	const mm = clamped % 60;
	return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function computeSeasonalLatFactor(season: SeasonDefinition, latitude = 47.3769): number {
	// Dezente Breitengrad-Anpassung relativ zur Schweiz (~47.4° N)
	const absLat = Math.min(66, Math.max(0, Math.abs(latitude)));
	const latOffset = (47.4 - absLat) / 47.4; // positiv südlicher, negativ nördlicher
	const seasonalLatSensitivity =
		season.key === 'winter' ? 0.35 : season.key === 'summer' ? 0.08 : 0.18;
	return Math.min(1.22, Math.max(0.55, 1 + latOffset * seasonalLatSensitivity));
}

/**
 * Liefert das maximale sonnige Peak-Potenzial (kW) über alle 4 Jahreszeiten
 * als stabile Y-Achsen-Referenz beim Umschalten zwischen Sonnig, Wechselhaft und Bewölkt.
 */
export function getSeasonalSunnyPeakKw(pvKwp: number, latitude = 47.3769): number {
	const safePv = Math.max(0, pvKwp);
	if (safePv <= 0) return 0;

	let maxKw = 0;
	for (const season of SEASONS) {
		const latFactor = computeSeasonalLatFactor(season, latitude);
		const peakKw = safePv * Math.min(1, Math.max(0, season.peakYieldFactor * latFactor));
		if (peakKw > maxKw) {
			maxKw = peakKw;
		}
	}
	return round2(maxKw);
}

function computeWeatherModulation(
	weatherDay: WeatherDayType,
	seasonKey: SeasonKey,
	dayFraction: number
): { bellExponent: number; transmission: number } {
	if (weatherDay === 'sunny') {
		return { bellExponent: 1.35, transmission: 1 };
	}

	if (weatherDay === 'partly_cloudy') {
		// Deterministische Wolkenzüge über den Tag (~58–62 % Tagesertrag, sichtbare Einbrüche & Sonnenfenster)
		const rawTransmission =
			0.62 +
			0.19 * Math.sin(2 * Math.PI * 2.5 * dayFraction + 0.4) +
			0.11 * Math.cos(2 * Math.PI * 4.5 * dayFraction - 0.3);
		return {
			bellExponent: 1.35,
			transmission: Math.min(0.88, Math.max(0.32, rawTransmission))
		};
	}

	// Bewölkt: flachere Diffuslicht-Kurve (~22–28 % Tagesertrag, im Winter bei Hochnebel etwas tiefer)
	const baseDiffuse = seasonKey === 'winter' ? 0.2 : 0.24;
	const gentleWave = 0.03 * Math.sin(2 * Math.PI * 1.5 * dayFraction + 0.5);
	return {
		bellExponent: 1.05,
		transmission: Math.min(0.32, Math.max(0.15, baseDiffuse + gentleWave))
	};
}

function computeSeasonalSolarKw(
	pvKwp: number,
	season: SeasonDefinition,
	hour: number,
	latitude = 47.3769,
	weatherDay: WeatherDayType = 'sunny'
): number {
	const safePv = Math.max(0, pvKwp);
	if (safePv <= 0) return 0;

	if (hour <= season.sunriseHour || hour >= season.sunsetHour) {
		return 0;
	}

	const latFactor = computeSeasonalLatFactor(season, latitude);
	const dayFraction = (hour - season.sunriseHour) / (season.sunsetHour - season.sunriseHour);
	const { bellExponent, transmission } = computeWeatherModulation(
		weatherDay,
		season.key,
		dayFraction
	);
	const bellCurve = Math.pow(Math.sin(Math.PI * dayFraction), bellExponent);
	const yieldFactor = Math.min(
		1,
		Math.max(0, season.peakYieldFactor * latFactor * bellCurve * transmission)
	);
	return round2(safePv * yieldFactor);
}

function computeHourlyConsumption(
	config: EnergySystemConfig,
	season: SeasonDefinition,
	hour: number
): { totalKw: number; evKw: number } {
	let householdKw = Math.max(0, config.baseLoadKw);

	if (config.consumers.light) {
		const isLightOn = season.lightWindows.some(([start, end]) => hour >= start && hour < end);
		if (isLightOn) {
			householdKw += LIGHT_POWER_KW;
		}
	}

	if (
		config.consumers.cookingLunch &&
		hour >= CONSUMER_TIME_WINDOWS.cookingLunch.startHour &&
		hour < CONSUMER_TIME_WINDOWS.cookingLunch.endHour
	) {
		householdKw += COOKING_POWER_KW;
	}

	if (
		config.consumers.cookingDinner &&
		hour >= CONSUMER_TIME_WINDOWS.cookingDinner.startHour &&
		hour < CONSUMER_TIME_WINDOWS.cookingDinner.endHour
	) {
		householdKw += COOKING_POWER_KW;
	}

	if (
		config.consumers.washingMachine &&
		hour >= CONSUMER_TIME_WINDOWS.washingMachine.startHour &&
		hour < CONSUMER_TIME_WINDOWS.washingMachine.endHour
	) {
		householdKw += WASHING_POWER_KW;
	}

	let evKw = 0;
	if (config.consumers.evCharging && config.evChargingKw > 0) {
		const startHour = Number.isFinite(config.evChargingStartHour)
			? Math.min(23, Math.max(0, config.evChargingStartHour))
			: DEFAULT_EV_CHARGING_WINDOW.startHour;
		const endHour = Number.isFinite(config.evChargingEndHour)
			? Math.min(24, Math.max(startHour + 1, config.evChargingEndHour))
			: DEFAULT_EV_CHARGING_WINDOW.endHour;

		if (hour >= startHour && hour < endHour) {
			evKw = Math.min(
				CONFIG_LIMITS.evChargingKw.max,
				Math.max(CONFIG_LIMITS.evChargingKw.min, config.evChargingKw)
			);
		}
	}

	return {
		totalKw: round2(householdKw + evKw),
		evKw: round2(evKw)
	};
}

/**
 * Passt den Batteriespeicher für ein 15-Minuten-Intervall direkt anhand der Energiebilanz an:
 * ΔE (15 min) = Solarertrag (15 min) - Verbrauch Total (15 min).
 * Begrenzt auf [0 kWh (0 %), batteryCapacityKwh (100 % voll gemäss eingestelltem Parameter)].
 * - Batterie voll (100 %) & Überschuss (> 0): Netzeinspeisung = Ertrag - Verbrauch Total (bzw. Rest nach Voll-Ladung).
 * - Batterie leer (0 %) & Defizit (< 0): Netzbezug = Verbrauch Total - Ertrag (bzw. Rest nach Entladung auf 0 %).
 */
function stepBatteryInterval(
	startKwh: number,
	capacityKwh: number,
	solarKw: number,
	consumptionKw: number,
	dtHours: number
): {
	nextKwh: number;
	effectiveBatteryPowerKw: number;
	batteryMode: BatteryMode;
	gridKw: number;
	gridExportKwh: number;
	gridImportKwh: number;
} {
	const capacity = Math.max(0, capacityKwh);
	const clampedStartKwh = capacity <= 0 ? 0 : Math.min(capacity, Math.max(0, startKwh));

	const solarKwh15m = solarKw * dtHours;
	const consumptionKwh15m = consumptionKw * dtHours;
	const netEnergyKwh = solarKwh15m - consumptionKwh15m;

	const nextKwh =
		capacity <= 0 ? 0 : round3(Math.min(capacity, Math.max(0, clampedStartKwh + netEnergyKwh)));
	const actualBatteryDeltaKwh = nextKwh - clampedStartKwh;
	const gridEnergyKwh = netEnergyKwh - actualBatteryDeltaKwh;
	const gridExportKwh = gridEnergyKwh > 0 ? gridEnergyKwh : 0;
	const gridImportKwh = gridEnergyKwh < 0 ? Math.abs(gridEnergyKwh) : 0;

	const effectiveBatteryPowerKw = dtHours > 0 ? round2(actualBatteryDeltaKwh / dtHours) : 0;
	const batteryMode: BatteryMode =
		capacity <= 0
			? 'disabled'
			: effectiveBatteryPowerKw > 0.05
				? 'charging'
				: effectiveBatteryPowerKw < -0.05
					? 'discharging'
					: 'idle';
	const gridKw = dtHours > 0 ? round2(gridEnergyKwh / dtHours) : 0;

	return {
		nextKwh,
		effectiveBatteryPowerKw,
		batteryMode,
		gridKw,
		gridExportKwh,
		gridImportKwh
	};
}

/**
 * Simuliert einen repräsentativen 24h-Tag für eine Jahreszeit im 15-Minuten-Raster.
 * Ein vorgeschalteter Einschwing-Tag sorgt dafür, dass der angezeigte 24h-Tag um 00:00
 * mit dem realistischen Rest-Ladestand der jeweiligen Saison startet (0 % bis 100 % von batteryCapacityKwh).
 */
export function simulateSeasonalDay(
	config: EnergySystemConfig,
	season: SeasonDefinition,
	latitude = 47.3769,
	weatherDay: WeatherDayType = 'sunny'
): SeasonalDaySimulation {
	const capacity = Math.max(0, config.batteryCapacityKwh);
	let batteryKwh = 0;

	// Einschwing-Tage, damit 00:00 und 24:00 im eingeschwungenen Saison-Zyklus liegen
	for (let warmupDay = 0; warmupDay < 2; warmupDay++) {
		for (let step = 0; step < STEPS_PER_DAY; step++) {
			const hour = step * STEP_HOURS;
			const midHour = hour + STEP_HOURS / 2;
			const solarKw = computeSeasonalSolarKw(config.pvKwp, season, midHour, latitude, weatherDay);
			const { totalKw } = computeHourlyConsumption(config, season, hour);
			const result = stepBatteryInterval(batteryKwh, capacity, solarKw, totalKw, STEP_HOURS);
			batteryKwh = result.nextKwh;
		}
	}

	// Angezeigter Tag (Tag 2)
	const points: SeasonalChartPoint[] = [];
	let solarKwh = 0;
	let consumptionKwh = 0;
	let gridImportKwh = 0;
	let gridExportKwh = 0;
	let peakSolarKw = 0;
	let peakConsumptionKw = 0;

	for (let step = 0; step < STEPS_PER_DAY; step++) {
		const hour = step * STEP_HOURS;
		const midHour = hour + STEP_HOURS / 2;
		const solarKw = computeSeasonalSolarKw(config.pvKwp, season, midHour, latitude, weatherDay);
		const { totalKw, evKw } = computeHourlyConsumption(config, season, hour);
		const result = stepBatteryInterval(batteryKwh, capacity, solarKw, totalKw, STEP_HOURS);

		points.push({
			hour,
			label: formatHourLabel(hour),
			solarKw,
			houseConsumptionKw: round2(Math.max(0, totalKw - evKw)),
			consumptionTotalKw: totalKw,
			evChargerKw: evKw,
			batteryKwh: round2(batteryKwh),
			batteryPowerKw: result.effectiveBatteryPowerKw,
			batteryMode: result.batteryMode,
			gridKw: result.gridKw
		});

		batteryKwh = result.nextKwh;
		solarKwh += solarKw * STEP_HOURS;
		consumptionKwh += totalKw * STEP_HOURS;
		gridImportKwh += result.gridImportKwh;
		gridExportKwh += result.gridExportKwh;
		if (solarKw > peakSolarKw) peakSolarKw = solarKw;
		if (totalKw > peakConsumptionKw) peakConsumptionKw = totalKw;
	}

	// Abschlusspunkt bei 24:00 Uhr für bündige 00:00–24:00 Darstellung
	const midnightConsumption = computeHourlyConsumption(config, season, 0);
	const midnightResult = stepBatteryInterval(
		batteryKwh,
		capacity,
		0,
		midnightConsumption.totalKw,
		STEP_HOURS
	);
	points.push({
		hour: 24,
		label: '24:00',
		solarKw: 0,
		houseConsumptionKw: round2(Math.max(0, midnightConsumption.totalKw - midnightConsumption.evKw)),
		consumptionTotalKw: midnightConsumption.totalKw,
		evChargerKw: midnightConsumption.evKw,
		batteryKwh: round2(batteryKwh),
		batteryPowerKw: midnightResult.effectiveBatteryPowerKw,
		batteryMode: midnightResult.batteryMode,
		gridKw: midnightResult.gridKw
	});

	const autarkyPercent =
		consumptionKwh <= 0
			? 100
			: Math.max(
					0,
					Math.min(100, Math.round(((consumptionKwh - gridImportKwh) / consumptionKwh) * 100))
				);

	return {
		season,
		weatherDay,
		points,
		totals: {
			solarKwh: round1(solarKwh),
			consumptionKwh: round1(consumptionKwh),
			gridImportKwh: round1(gridImportKwh),
			gridExportKwh: round1(gridExportKwh),
			autarkyPercent,
			peakSolarKw: round1(peakSolarKw),
			peakConsumptionKw: round1(peakConsumptionKw)
		}
	};
}

export function simulateAllSeasons(
	config: EnergySystemConfig,
	latitude = 47.3769,
	weatherDay: WeatherDayType = 'sunny'
): SeasonalDaySimulation[] {
	return SEASONS.map((season) => simulateSeasonalDay(config, season, latitude, weatherDay));
}

/**
 * Bestimmt die aktuelle meteorologische Jahreszeit für ein Datum (Standard: jetzt).
 */
export function getCurrentSeasonKey(date: Date = new Date()): SeasonKey {
	const month = date.getMonth() + 1; // 1..12
	if (month === 12 || month <= 2) return 'winter';
	if (month >= 3 && month <= 5) return 'spring';
	if (month >= 6 && month <= 8) return 'summer';
	return 'autumn';
}

/**
 * Ermittelt Stunde und Minute in der Schweizer Zeitzone (Europe/Zurich).
 */
export function getZurichClockTime(date: Date = new Date()): {
	hour: number;
	minute: number;
	decimalHour: number;
	formatted: string;
} {
	const parts = new Intl.DateTimeFormat('de-CH', {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
		timeZone: 'Europe/Zurich'
	}).formatToParts(date);

	const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? date.getHours());
	const rawMinute = Number(parts.find((p) => p.type === 'minute')?.value ?? date.getMinutes());
	const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
	const minute = Number.isFinite(rawMinute) ? Math.min(59, Math.max(0, rawMinute)) : 0;

	return {
		hour,
		minute,
		decimalHour: hour + minute / 60,
		formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
	};
}

export interface LiveSeasonalSnapshot {
	summary: EnergyFlowSummary;
	batterySocPercent: number;
	point: SeasonalChartPoint;
	liveHour: number;
	clockLabel: string;
}

/**
 * Greift aus einer berechneten 24h-Saison-Simulation den exakten 15-Minuten-Zustand
 * für die aktuelle Live-Uhrzeit (Europe/Zurich) ab und baut daraus das EnergyFlowSummary
 * für das obere Energie-Cockpit.
 */
export function extractLiveEnergyFlowFromSeason(
	simulation: SeasonalDaySimulation,
	config: EnergySystemConfig,
	now: Date = new Date()
): LiveSeasonalSnapshot {
	const clock = getZurichClockTime(now);
	const totalMinutes = clock.hour * 60 + clock.minute;
	const slotIndex = Math.min(
		STEPS_PER_DAY - 1,
		Math.max(0, Math.floor(totalMinutes / STEP_MINUTES))
	);
	const point = simulation.points[slotIndex] ?? simulation.points[0];

	const solarKw = round1(point.solarKw);
	const houseConsumptionKw = round1(point.houseConsumptionKw);
	const wallboxKw = round1(point.evChargerKw);
	const totalConsumptionKw = round1(point.consumptionTotalKw);
	const consumersKw = round1(Math.max(0, totalConsumptionKw - Math.max(0, config.baseLoadKw)));

	const capacity = Math.max(0, config.batteryCapacityKwh);
	const batteryStoredKwh = round1(point.batteryKwh);
	const batterySocPercent =
		capacity <= 0 ? 0 : Math.min(100, Math.max(0, Math.round((point.batteryKwh / capacity) * 100)));
	const batteryPowerKw = round1(point.batteryPowerKw);
	const batteryMode: BatteryMode = capacity <= 0 ? 'disabled' : point.batteryMode;

	const gridPowerKw = round1(point.gridKw);
	let gridMode: GridMode = 'balanced';
	if (gridPowerKw > 0.05) {
		gridMode = 'feed_in';
	} else if (gridPowerKw < -0.05) {
		gridMode = 'grid_import';
	}

	const gridImportKw = gridMode === 'grid_import' ? Math.abs(gridPowerKw) : 0;
	const autarkyPercent =
		totalConsumptionKw <= 0
			? 100
			: Math.max(
					0,
					Math.min(100, Math.round(((totalConsumptionKw - gridImportKw) / totalConsumptionKw) * 100))
				);

	return {
		summary: {
			solarKw,
			consumersKw,
			houseConsumptionKw,
			wallboxKw,
			totalConsumptionKw,
			batteryStoredKwh,
			batteryPowerKw,
			batteryMode,
			gridPowerKw,
			gridMode,
			autarkyPercent
		},
		batterySocPercent,
		point,
		liveHour: clock.decimalHour,
		clockLabel: clock.formatted
	};
}
