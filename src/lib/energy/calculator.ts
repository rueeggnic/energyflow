import {
	CONSUMER_CATALOG,
	DEFAULT_WEATHER_PROFILE,
	MAX_BATTERY_POWER_KW,
	type BatteryMode,
	type EnergyFlowSummary,
	type EnergySystemConfig,
	type GridMode,
	type WeatherProfile
} from '#lib/energy/types.ts';

function round1(value: number): number {
	const rounded = Math.round(value * 10) / 10;
	return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Berechnet die aktuelle PV-Leistung anhand der installierten Anlagengrösse und des Wetterprofils.
 * Hinweis: Aktuell vereinfachtes Faktor-Modell für den Prototyp; als Erweiterungspunkt für ein
 * wetterbasiertes Einstrahlungsmodell (z. B. W/m², Bewölkung, Sonnenstand) gekapselt.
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
			wallboxKw += consumer.powerKw;
		} else {
			householdConsumersKw += consumer.powerKw;
		}
	}

	const consumersKw = round1(householdConsumersKw + wallboxKw);
	const houseConsumptionKw = round1(Math.max(0, config.baseLoadKw) + householdConsumersKw);
	wallboxKw = round1(wallboxKw);
	const totalConsumptionKw = round1(houseConsumptionKw + wallboxKw);

	const batteryCapacityKwh = Math.max(0, config.batteryCapacityKwh);
	const batterySocPercent = Math.min(100, Math.max(0, config.batterySocPercent));
	const batteryStoredKwh = round1((batteryCapacityKwh * batterySocPercent) / 100);

	const netAfterSolar = solarKw - totalConsumptionKw;

	let batteryPowerKw = 0;
	let batteryMode: BatteryMode = 'idle';

	if (batteryCapacityKwh <= 0) {
		batteryMode = 'disabled';
		batteryPowerKw = 0;
	} else if (netAfterSolar > 0.05 && batterySocPercent < 100) {
		batteryPowerKw = round1(Math.min(netAfterSolar, MAX_BATTERY_POWER_KW));
		batteryMode = batteryPowerKw > 0 ? 'charging' : 'idle';
	} else if (netAfterSolar < -0.05 && batterySocPercent > 5) {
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
