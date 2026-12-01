export type ConsumerKey = 'light' | 'cooking' | 'washingMachine' | 'evCharging';
export type ScenarioStatus = 'entwurf' | 'gespeichert' | 'abgeschlossen';
export type GridMode = 'balanced' | 'feed_in' | 'grid_import';
export type BatteryMode = 'idle' | 'charging' | 'discharging' | 'disabled';

export interface ConsumerDefinition {
	key: ConsumerKey;
	label: string;
	powerKw: number;
	isWallbox: boolean;
}

export interface ConsumerState {
	light: boolean;
	cooking: boolean;
	washingMachine: boolean;
	evCharging: boolean;
}

export type WeatherIconType =
	| 'sun'
	| 'partly-cloudy'
	| 'cloud'
	| 'fog'
	| 'rain'
	| 'snow'
	| 'storm';

export interface WeatherProfile {
	location: string;
	conditionLabel: string;
	temperatureC: number;
	icon: WeatherIconType;
	weatherCode?: number;
	cloudCoverPercent?: number;
	isDay?: boolean;
	source: 'live' | 'fallback';
	fetchedAt: string;
	/**
	 * Prototyp-Vereinfachung: statischer Ertragsfaktor (0..1) für aktuelle Wetterlage.
	 * Langfristig durch ein physikalisches Wetter-/Einstrahlungsmodell (z. B. Globalstrahlung,
	 * Bewölkungsgrad, Sonnenstand, Modulwirkungsgrad) zu ersetzen.
	 */
	solarYieldFactor: number;
}

export interface EnergySystemConfig {
	pvKwp: number;
	batteryCapacityKwh: number;
	batterySocPercent: number;
	baseLoadKw: number;
	consumers: ConsumerState;
}

export interface EnergyFlowSummary {
	solarKw: number;
	consumersKw: number;
	houseConsumptionKw: number;
	wallboxKw: number;
	totalConsumptionKw: number;
	batteryStoredKwh: number;
	batteryPowerKw: number;
	batteryMode: BatteryMode;
	gridPowerKw: number;
	gridMode: GridMode;
	autarkyPercent: number;
}

export interface EnergyScenario {
	id: string;
	name: string;
	location: string;
	description: string;
	status: ScenarioStatus;
	config: EnergySystemConfig;
	summary: EnergyFlowSummary;
	createdAt: string;
	updatedAt: string;
}

export interface ScenarioInput {
	name: string;
	location: string;
	description: string;
	status: ScenarioStatus;
	config: EnergySystemConfig;
}

export const CONSUMER_CATALOG: readonly ConsumerDefinition[] = [
	{ key: 'light', label: 'Licht', powerKw: 0.3, isWallbox: false },
	{ key: 'cooking', label: 'Kochen', powerKw: 2.2, isWallbox: false },
	{ key: 'washingMachine', label: 'Waschmaschine', powerKw: 1.8, isWallbox: false },
	{ key: 'evCharging', label: 'E-Auto laden', powerKw: 11.0, isWallbox: true }
] as const;

export const CONFIG_LIMITS = {
	pvKwp: { min: 0, max: 20, step: 0.5 },
	batteryCapacityKwh: { min: 0, max: 20, step: 1 },
	batterySocPercent: { min: 0, max: 100, step: 1 },
	baseLoadKw: { min: 0, max: 5, step: 0.1 }
} as const;

export const MAX_BATTERY_POWER_KW = 5.0;

export const DEFAULT_WEATHER_PROFILE: WeatherProfile = {
	location: 'Zürich, Schweiz',
	conditionLabel: 'Bewölkt',
	temperatureC: 17,
	icon: 'cloud',
	weatherCode: 3,
	cloudCoverPercent: 78,
	isDay: true,
	source: 'fallback',
	fetchedAt: '',
	solarYieldFactor: 0.22
};

export const SCENARIO_STATUS_LABELS: Record<ScenarioStatus, string> = {
	entwurf: 'Entwurf',
	gespeichert: 'Gespeichert',
	abgeschlossen: 'Abgeschlossen'
};

export function createDefaultConfig(): EnergySystemConfig {
	return {
		pvKwp: 10,
		batteryCapacityKwh: 12,
		batterySocPercent: 64,
		baseLoadKw: 1.2,
		consumers: {
			light: false,
			cooking: false,
			washingMachine: false,
			evCharging: false
		}
	};
}
