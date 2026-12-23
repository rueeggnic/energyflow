import {
	CONFIG_LIMITS,
	DEFAULT_EV_CHARGING_WINDOW,
	DEFAULT_WEATHER_PROFILE,
	type EnergyFlowSummary,
	type EnergySystemConfig,
	type ScenarioInput,
	type ScenarioStatus
} from '#lib/energy/types.ts';

const VALID_STATUSES: readonly ScenarioStatus[] = ['entwurf', 'gespeichert', 'abgeschlossen'];

export interface ValidationResult {
	valid: boolean;
	errors: Record<string, string>;
	data?: ScenarioInput;
}

export interface ConfigurationWarning {
	code: string;
	message: string;
}

function parseNumber(raw: FormDataEntryValue | null, fallback: number): number {
	if (typeof raw !== 'string' || raw.trim() === '') return fallback;
	const parsed = Number(raw);
	return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function parseBool(raw: FormDataEntryValue | null): boolean {
	return raw === 'true' || raw === 'on' || raw === '1';
}

export function validateScenarioInput(input: ScenarioInput): ValidationResult {
	const errors: Record<string, string> = {};

	const name = input.name.trim();
	const location = input.location.trim();
	const description = input.description.trim();
	const status = input.status;
	const {
		pvKwp,
		batteryCapacityKwh,
		batterySocPercent,
		baseLoadKw,
		evChargingKw,
		evChargingStartHour,
		evChargingEndHour,
		consumers
	} = input.config;

	if (name.length < 2) {
		errors.name = 'Bitte gib einen Szenario-Namen mit mindestens 2 Zeichen ein.';
	} else if (name.length > 80) {
		errors.name = 'Der Szenario-Name darf maximal 80 Zeichen lang sein.';
	} else if (!/[a-zA-Z0-9äöüÄÖÜ]/.test(name)) {
		errors.name = 'Der Szenario-Name muss mindestens einen Buchstaben oder eine Zahl enthalten.';
	}

	if (location.length < 2) {
		errors.location = 'Bitte gib einen Standort an (z. B. Zürich, Schweiz).';
	} else if (location.length > 80) {
		errors.location = 'Der Standort darf maximal 80 Zeichen lang sein.';
	}

	if (description.length > 300) {
		errors.description = 'Die Notiz darf maximal 300 Zeichen lang sein.';
	}

	if (!VALID_STATUSES.includes(status)) {
		errors.status = 'Ungültiger Status gewählt.';
	}

	if (
		!Number.isFinite(pvKwp) ||
		pvKwp < CONFIG_LIMITS.pvKwp.min ||
		pvKwp > CONFIG_LIMITS.pvKwp.max
	) {
		errors.pvKwp = `PV-Leistung muss zwischen ${CONFIG_LIMITS.pvKwp.min} und ${CONFIG_LIMITS.pvKwp.max} kWp liegen.`;
	}

	if (
		!Number.isFinite(batteryCapacityKwh) ||
		batteryCapacityKwh < CONFIG_LIMITS.batteryCapacityKwh.min ||
		batteryCapacityKwh > CONFIG_LIMITS.batteryCapacityKwh.max
	) {
		errors.batteryCapacityKwh = `Batteriespeicher muss zwischen ${CONFIG_LIMITS.batteryCapacityKwh.min} und ${CONFIG_LIMITS.batteryCapacityKwh.max} kWh liegen.`;
	}

	if (
		!Number.isFinite(batterySocPercent) ||
		batterySocPercent < CONFIG_LIMITS.batterySocPercent.min ||
		batterySocPercent > CONFIG_LIMITS.batterySocPercent.max
	) {
		errors.batterySocPercent = 'Batterie-Ladezustand muss zwischen 0 und 100 % liegen.';
	}

	if (
		!Number.isFinite(baseLoadKw) ||
		baseLoadKw < CONFIG_LIMITS.baseLoadKw.min ||
		baseLoadKw > CONFIG_LIMITS.baseLoadKw.max
	) {
		errors.baseLoadKw = `Grundverbrauch muss zwischen ${CONFIG_LIMITS.baseLoadKw.min} und ${CONFIG_LIMITS.baseLoadKw.max} kW liegen.`;
	}

	const rawEvKw =
		typeof evChargingKw === 'number'
			? evChargingKw
			: consumers.evCharging
				? CONFIG_LIMITS.evChargingKw.max
				: 0;
	if (
		!Number.isFinite(rawEvKw) ||
		rawEvKw < CONFIG_LIMITS.evChargingKw.min ||
		rawEvKw > CONFIG_LIMITS.evChargingKw.max
	) {
		errors.evChargingKw = `E-Auto-Ladeleistung muss zwischen ${CONFIG_LIMITS.evChargingKw.min} und ${CONFIG_LIMITS.evChargingKw.max} kW liegen.`;
	}

	const rawEvStart =
		typeof evChargingStartHour === 'number'
			? evChargingStartHour
			: DEFAULT_EV_CHARGING_WINDOW.startHour;
	const rawEvEnd =
		typeof evChargingEndHour === 'number' ? evChargingEndHour : DEFAULT_EV_CHARGING_WINDOW.endHour;

	if (
		!Number.isFinite(rawEvStart) ||
		rawEvStart < CONFIG_LIMITS.evChargingStartHour.min ||
		rawEvStart > CONFIG_LIMITS.evChargingStartHour.max ||
		!Number.isFinite(rawEvEnd) ||
		rawEvEnd < CONFIG_LIMITS.evChargingEndHour.min ||
		rawEvEnd > CONFIG_LIMITS.evChargingEndHour.max ||
		rawEvEnd <= rawEvStart
	) {
		errors.evChargingWindow = 'Die E-Auto-Ladespanne muss zwischen 00:00 und 24:00 Uhr liegen.';
	}

	if (Object.keys(errors).length > 0) {
		return { valid: false, errors };
	}

	const normalizedEvKw = Math.round(rawEvKw);
	const evActive = Boolean(consumers.evCharging) && normalizedEvKw > 0;
	const cookingLunch = Boolean(consumers.cookingLunch);
	const cookingDinner = Boolean(consumers.cookingDinner);
	const cookingAny = cookingLunch || cookingDinner || Boolean(consumers.cooking);

	return {
		valid: true,
		errors: {},
		data: {
			name,
			location,
			description,
			status,
			config: {
				pvKwp,
				batteryCapacityKwh,
				batterySocPercent,
				baseLoadKw,
				evChargingKw: evActive ? normalizedEvKw : 0,
				evChargingStartHour: Math.round(rawEvStart),
				evChargingEndHour: Math.round(rawEvEnd),
				consumers: {
					light: Boolean(consumers.light),
					cooking: cookingAny,
					cookingLunch,
					cookingDinner: cookingLunch || cookingDinner ? cookingDinner : Boolean(consumers.cooking),
					washingMachine: Boolean(consumers.washingMachine),
					evCharging: evActive
				}
			}
		}
	};
}

export function parseAndValidateScenarioForm(formData: FormData): ValidationResult {
	const evActive = parseBool(formData.get('consumer_evCharging'));
	const hasSplitCooking =
		formData.has('consumer_cookingLunch') || formData.has('consumer_cookingDinner');
	const legacyCooking = parseBool(formData.get('consumer_cooking'));
	const cookingLunch = hasSplitCooking ? parseBool(formData.get('consumer_cookingLunch')) : false;
	const cookingDinner = hasSplitCooking
		? parseBool(formData.get('consumer_cookingDinner'))
		: legacyCooking;

	return validateScenarioInput({
		name: String(formData.get('name') ?? ''),
		location: String(formData.get('location') ?? DEFAULT_WEATHER_PROFILE.location),
		description: String(formData.get('description') ?? ''),
		status: String(formData.get('status') ?? 'gespeichert').trim() as ScenarioStatus,
		config: {
			pvKwp: parseNumber(formData.get('pvKwp'), 10),
			batteryCapacityKwh: parseNumber(formData.get('batteryCapacityKwh'), 0),
			batterySocPercent: parseNumber(formData.get('batterySocPercent'), 64),
			baseLoadKw: parseNumber(formData.get('baseLoadKw'), 1.2),
			evChargingKw: parseNumber(
				formData.get('evChargingKw'),
				evActive ? CONFIG_LIMITS.evChargingKw.max : 0
			),
			evChargingStartHour: parseNumber(
				formData.get('evChargingStartHour'),
				DEFAULT_EV_CHARGING_WINDOW.startHour
			),
			evChargingEndHour: parseNumber(
				formData.get('evChargingEndHour'),
				DEFAULT_EV_CHARGING_WINDOW.endHour
			),
			consumers: {
				light: parseBool(formData.get('consumer_light')),
				cooking: cookingLunch || cookingDinner,
				cookingLunch,
				cookingDinner,
				washingMachine: parseBool(formData.get('consumer_washingMachine')),
				evCharging: evActive
			}
		}
	});
}

export function getConfigurationWarnings(
	config: EnergySystemConfig,
	summary: EnergyFlowSummary
): ConfigurationWarning[] {
	const warnings: ConfigurationWarning[] = [];

	if (config.pvKwp === 0 && config.batteryCapacityKwh > 0) {
		warnings.push({
			code: 'battery_without_pv',
			message:
				'Batteriespeicher ohne PV-Leistung: Der Speicher kann aktuell nicht über Solarstrom geladen werden.'
		});
	}

	if (summary.gridMode === 'grid_import' && Math.abs(summary.gridPowerKw) >= 8) {
		warnings.push({
			code: 'high_grid_import',
			message: `Hoher Netzbezug (${Math.abs(summary.gridPowerKw).toFixed(1)} kW): Prüfe, ob energieintensive Verbraucher zeitlich verschoben werden können.`
		});
	}

	if (summary.totalConsumptionKw === 0) {
		warnings.push({
			code: 'zero_consumption',
			message:
				'Gesamtverbrauch beträgt 0.0 kW – prüfe, ob ein realistischer Grundverbrauch eingestellt ist.'
		});
	}

	return warnings;
}
