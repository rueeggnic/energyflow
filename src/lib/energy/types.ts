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
	cookingLunch: boolean;
	cookingDinner: boolean;
	washingMachine: boolean;
	evCharging: boolean;
}

export type WeatherIconType =
	| 'sun'
	| 'moon'
	| 'partly-cloudy'
	| 'cloud'
	| 'fog'
	| 'rain'
	| 'snow'
	| 'storm';

export interface LocationSelection {
	label: string;
	latitude: number;
	longitude: number;
}

export interface GeocodingSuggestion extends LocationSelection {
	id: number;
	name: string;
	country?: string;
	admin1?: string;
	postcodes?: string[];
}

export interface WeatherProfile {
	location: string;
	latitude?: number;
	longitude?: number;
	conditionLabel: string;
	temperatureC: number;
	icon: WeatherIconType;
	weatherCode?: number;
	cloudCoverPercent?: number;
	/** Aktuelle Globalstrahlung (shortwave_radiation) in W/m² */
	solarRadiationWm2?: number;
	isDay?: boolean;
	source: 'live' | 'fallback';
	fetchedAt: string;
	/**
	 * Berechneter PV-Ertragsfaktor (0..1) auf Basis von Globalstrahlung (shortwave_radiation),
	 * Tageszeit (isDay) und Bewölkung.
	 */
	solarYieldFactor: number;
}

export interface EnergySystemConfig {
	pvKwp: number;
	batteryCapacityKwh: number;
	batterySocPercent: number;
	/** Optionaler exakter Energieinhalt in kWh */
	batteryStoredKwh?: number;
	baseLoadKw: number;
	evChargingKw: number;
	/** Startstunde der E-Auto-Ladespanne im 24h-Profil (0–23 Uhr) */
	evChargingStartHour: number;
	/** Endstunde der E-Auto-Ladespanne im 24h-Profil (1–24 Uhr) */
	evChargingEndHour: number;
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
	baseLoadKw: { min: 0, max: 5, step: 0.1 },
	evChargingKw: { min: 0, max: 11, step: 1 },
	evChargingStartHour: { min: 0, max: 23, step: 1 },
	evChargingEndHour: { min: 1, max: 24, step: 1 }
} as const;

export const MAX_BATTERY_POWER_KW = 5.0;
/** Wirkungsgrad (η) bei der Energieabgabe aus dem Batteriespeicher */
export const BATTERY_DISCHARGE_EFFICIENCY = 0.9;
/** Minimaler Ladezustand in Prozent (Entladung bis 0 % / 0.0 kWh) */
export const MIN_BATTERY_SOC_PERCENT = 0;

export const DEFAULT_LOCATION: LocationSelection = {
	label: 'Zürich, Schweiz',
	latitude: 47.3769,
	longitude: 8.5417
};

export const DEFAULT_WEATHER_PROFILE: WeatherProfile = {
	location: DEFAULT_LOCATION.label,
	latitude: DEFAULT_LOCATION.latitude,
	longitude: DEFAULT_LOCATION.longitude,
	conditionLabel: 'Bewölkt',
	temperatureC: 17,
	icon: 'cloud',
	weatherCode: 3,
	cloudCoverPercent: 78,
	solarRadiationWm2: 260,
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

export const DEFAULT_EV_CHARGING_WINDOW = {
	startHour: 18,
	endHour: 21
} as const;

export function createDefaultConfig(): EnergySystemConfig {
	return {
		pvKwp: 10,
		batteryCapacityKwh: 0,
		batterySocPercent: 64,
		baseLoadKw: 1.2,
		evChargingKw: 0,
		evChargingStartHour: DEFAULT_EV_CHARGING_WINDOW.startHour,
		evChargingEndHour: DEFAULT_EV_CHARGING_WINDOW.endHour,
		consumers: {
			light: false,
			cooking: false,
			cookingLunch: false,
			cookingDinner: false,
			washingMachine: false,
			evCharging: false
		}
	};
}
