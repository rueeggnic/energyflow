import {
	BATTERY_DISCHARGE_EFFICIENCY,
	CONFIG_LIMITS,
	CONSUMER_CATALOG,
	DEFAULT_WEATHER_PROFILE,
	MAX_BATTERY_POWER_KW,
	MIN_BATTERY_SOC_PERCENT,
	type BatteryMode,
	type EnergyFlowSummary,
	type EnergySystemConfig,
	type GridMode,
	type WeatherProfile
} from '#lib/energy/types.ts';

const STC_IRRADIANCE_WM2 = 1000;
const PV_SYSTEM_PERFORMANCE_RATIO = 0.85;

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

export function resolveBatteryStoredKwh(config: EnergySystemConfig): number {
	const capacity = Math.max(0, config.batteryCapacityKwh);
	if (capacity <= 0) return 0;

	if (typeof config.batteryStoredKwh === 'number' && Number.isFinite(config.batteryStoredKwh)) {
		return round3(Math.min(capacity, Math.max(0, config.batteryStoredKwh)));
	}

	const soc = Math.min(100, Math.max(0, config.batterySocPercent));
	return round3((capacity * soc) / 100);
}

/**
 * Berechnet den PV-Ertragsfaktor (0..1) aus der aktuellen Globalstrahlung (shortwave_radiation in W/m²),
 * der Tageszeit (isDay) und der Bewölkung (Fallback, falls Strahlungswert fehlt).
 * Nachts (isDay === false) oder bei 0 W/m² Globalstrahlung ist der Faktor zwingend 0.
 */
export function calculateSolarYieldFactor(params: {
	solarRadiationWm2?: number;
	cloudCoverPercent?: number;
	isDay?: boolean;
}): number {
	if (params.isDay === false) {
		return 0;
	}

	if (typeof params.solarRadiationWm2 === 'number' && Number.isFinite(params.solarRadiationWm2)) {
		if (params.solarRadiationWm2 <= 0) {
			return 0;
		}
		const factor = (params.solarRadiationWm2 / STC_IRRADIANCE_WM2) * PV_SYSTEM_PERFORMANCE_RATIO;
		return Math.min(1, Math.max(0, Math.round(factor * 1000) / 1000));
	}

	const cloudCover =
		typeof params.cloudCoverPercent === 'number' && Number.isFinite(params.cloudCoverPercent)
			? Math.min(100, Math.max(0, params.cloudCoverPercent))
			: 50;
	const fallbackFactor = 0.85 - 0.7 * (cloudCover / 100);
	return Math.min(1, Math.max(0, Math.round(fallbackFactor * 1000) / 1000));
}

/**
 * Berechnet die aktuelle PV-Leistung anhand der installierten Anlagengrösse und des Wetterprofils.
 */
export function estimateSolarOutputKw(
	pvKwp: number,
	weather: WeatherProfile = DEFAULT_WEATHER_PROFILE
): number {
	const safePv = Math.max(0, pvKwp);
	const clampedFactor = Math.min(1, Math.max(0, weather.solarYieldFactor));
	return round1(safePv * clampedFactor);
}

export function calculateEnergyFlow(
	config: EnergySystemConfig,
	weather: WeatherProfile = DEFAULT_WEATHER_PROFILE
): EnergyFlowSummary {
	const solarKw = estimateSolarOutputKw(config.pvKwp, weather);

	let householdConsumersKw = 0;
	let wallboxKw = 0;

	for (const consumer of CONSUMER_CATALOG) {
		if (!config.consumers[consumer.key]) continue;
		if (consumer.isWallbox) {
			const rawEvKw =
				typeof config.evChargingKw === 'number' && Number.isFinite(config.evChargingKw)
					? config.evChargingKw
					: consumer.powerKw;
			const clampedEvKw = Math.min(
				CONFIG_LIMITS.evChargingKw.max,
				Math.max(CONFIG_LIMITS.evChargingKw.min, Math.round(rawEvKw))
			);
			wallboxKw += clampedEvKw;
		} else {
			householdConsumersKw += consumer.powerKw;
		}
	}

	const consumersKw = round1(householdConsumersKw + wallboxKw);
	const houseConsumptionKw = round1(Math.max(0, config.baseLoadKw) + householdConsumersKw);
	wallboxKw = round1(wallboxKw);
	const totalConsumptionKw = round1(houseConsumptionKw + wallboxKw);

	const batteryCapacityKwh = Math.max(0, config.batteryCapacityKwh);
	const batteryStoredKwhExact = resolveBatteryStoredKwh(config);
	const batteryStoredKwh = round1(batteryStoredKwhExact);
	const minBatteryKwh = (batteryCapacityKwh * MIN_BATTERY_SOC_PERCENT) / 100;

	const netAfterSolar = solarKw - totalConsumptionKw;

	let batteryPowerKw = 0;
	let batteryMode: BatteryMode = 'idle';

	if (batteryCapacityKwh <= 0) {
		batteryMode = 'disabled';
		batteryPowerKw = 0;
	} else if (netAfterSolar > 0.05 && batteryStoredKwhExact < batteryCapacityKwh - 0.001) {
		batteryPowerKw = round1(Math.min(netAfterSolar, MAX_BATTERY_POWER_KW));
		batteryMode = batteryPowerKw > 0 ? 'charging' : 'idle';
	} else if (netAfterSolar < -0.05 && batteryStoredKwhExact > minBatteryKwh + 0.001) {
		const discharge = round1(Math.min(Math.abs(netAfterSolar), MAX_BATTERY_POWER_KW));
		batteryPowerKw = discharge > 0 ? -discharge : 0;
		batteryMode = discharge > 0 ? 'discharging' : 'idle';
	}

	const gridPowerKw = round1(solarKw - totalConsumptionKw - batteryPowerKw);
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
			: Math.max(0, Math.min(100, Math.round(((totalConsumptionKw - gridImportKw) / totalConsumptionKw) * 100)));

	return {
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
	};
}

export interface BatteryStepResult {
	nextConfig: EnergySystemConfig;
	startKwh: number;
	nextKwh: number;
	deltaKwh: number;
	effectiveBatteryPowerKw: number;
	batteryMode: BatteryMode;
	summary: EnergyFlowSummary;
}

/**
 * Berechnet die Speicheränderung für ein diskretes Zeitintervall (Standard: 5 Minuten = 5/60 h):
 * - Überschuss (solar > verbrauch): Batterie nimmt den Nettozufluss auf (bis max. Kapazität).
 * - Defizit (verbrauch > solar): Batterie gibt gespeicherte Energie mit Wirkungsgrad η = 0.9
 *   wieder ab (bis 0 % / 0.0 kWh), d. h. interne Entnahme = Abgabe / 0.9.
 */
export function stepBattery5Minutes(
	config: EnergySystemConfig,
	weather: WeatherProfile = DEFAULT_WEATHER_PROFILE,
	durationMinutes = 5
): BatteryStepResult {
	const baseSummary = calculateEnergyFlow(config, weather);
	const capacity = Math.max(0, config.batteryCapacityKwh);
	const startKwh = resolveBatteryStoredKwh(config);
	const minKwh = (capacity * MIN_BATTERY_SOC_PERCENT) / 100;
	const dtHours = Math.max(0, durationMinutes) / 60;
	const netKw = baseSummary.solarKw - baseSummary.totalConsumptionKw;

	let nextKwh = startKwh;
	let effectiveBatteryPowerKw = 0;
	let batteryMode: BatteryMode = capacity <= 0 ? 'disabled' : 'idle';

	if (capacity <= 0 || dtHours <= 0) {
		nextKwh = capacity <= 0 ? 0 : startKwh;
	} else if (netKw > 0.05 && startKwh < capacity - 0.0005) {
		// Laden: Batterie nimmt überschüssigen Strom auf
		const maxChargeKw = Math.min(netKw, MAX_BATTERY_POWER_KW);
		const possibleGainKwh = maxChargeKw * dtHours;
		const freeKwh = Math.max(0, capacity - startKwh);
		const actualGainKwh = Math.min(possibleGainKwh, freeKwh);

		nextKwh = round3(Math.min(capacity, startKwh + actualGainKwh));
		effectiveBatteryPowerKw = actualGainKwh > 0.0001 ? round2(actualGainKwh / dtHours) : 0;
		batteryMode = effectiveBatteryPowerKw > 0 ? 'charging' : 'idle';
	} else if (netKw < -0.05 && startKwh > minKwh + 0.0005) {
		// Entladen: Abgabe mit Wirkungsgrad η = 0.9 (interne Entnahme = AC-Abgabe / η)
		const deficitKw = Math.abs(netKw);
		const usableKwh = Math.max(0, startKwh - minKwh);
		const maxDeliverableAcKw = (usableKwh * BATTERY_DISCHARGE_EFFICIENCY) / dtHours;
		const deliveredAcKw = Math.min(deficitKw, MAX_BATTERY_POWER_KW, maxDeliverableAcKw);
		const internalDrawKwh = (deliveredAcKw / BATTERY_DISCHARGE_EFFICIENCY) * dtHours;

		nextKwh = round3(Math.max(minKwh, startKwh - internalDrawKwh));
		effectiveBatteryPowerKw = deliveredAcKw > 0.005 ? -round2(deliveredAcKw) : 0;
		batteryMode = effectiveBatteryPowerKw < 0 ? 'discharging' : 'idle';
	}

	const nextSocPercent =
		capacity <= 0 ? 0 : Math.min(100, Math.max(0, Math.round((nextKwh / capacity) * 100)));

	const nextConfig: EnergySystemConfig = {
		...config,
		batteryStoredKwh: nextKwh,
		batterySocPercent: nextSocPercent,
		consumers: { ...config.consumers }
	};

	const gridPowerKw = round1(
		baseSummary.solarKw - baseSummary.totalConsumptionKw - effectiveBatteryPowerKw
	);
	let gridMode: GridMode = 'balanced';
	if (gridPowerKw > 0.05) {
		gridMode = 'feed_in';
	} else if (gridPowerKw < -0.05) {
		gridMode = 'grid_import';
	}

	const gridImportKw = gridMode === 'grid_import' ? Math.abs(gridPowerKw) : 0;
	const autarkyPercent =
		baseSummary.totalConsumptionKw <= 0
			? 100
			: Math.max(
					0,
					Math.min(
						100,
						Math.round(
							((baseSummary.totalConsumptionKw - gridImportKw) / baseSummary.totalConsumptionKw) *
								100
						)
					)
				);

	const summary: EnergyFlowSummary = {
		...baseSummary,
		batteryStoredKwh: round1(nextKwh),
		batteryPowerKw: round1(effectiveBatteryPowerKw),
		batteryMode,
		gridPowerKw,
		gridMode,
		autarkyPercent
	};

	return {
		nextConfig,
		startKwh,
		nextKwh,
		deltaKwh: round3(nextKwh - startKwh),
		effectiveBatteryPowerKw,
		batteryMode,
		summary
	};
}

export function formatKw(value: number): string {
	return `${Math.abs(value).toFixed(1)} kW`;
}

export function formatGridLabel(gridMode: GridMode): string {
	switch (gridMode) {
		case 'feed_in':
			return 'Einspeisung';
		case 'grid_import':
			return 'Netzbezug';
		default:
			return 'Ausgeglichen';
	}
}

export function formatBatteryStatus(batteryMode: BatteryMode): string {
	switch (batteryMode) {
		case 'charging':
			return 'wird geladen';
		case 'discharging':
			return 'wird entladen';
		case 'disabled':
			return 'kein Speicher';
		default:
			return 'Standby';
	}
}
