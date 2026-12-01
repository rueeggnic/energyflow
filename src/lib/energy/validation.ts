import {
	CONFIG_LIMITS,
	DEFAULT_WEATHER_PROFILE,
	type ScenarioInput,
	type ScenarioStatus
} from '#lib/energy/types.ts';

const VALID_STATUSES: readonly ScenarioStatus[] = ['entwurf', 'gespeichert', 'abgeschlossen'];

export interface ValidationResult {
	valid: boolean;
	errors: Record<string, string>;
	data?: ScenarioInput;
}

function parseNumber(raw: FormDataEntryValue | null, fallback: number): number {
	if (typeof raw !== 'string' || raw.trim() === '') return fallback;
	const parsed = Number(raw);
	return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function parseBool(raw: FormDataEntryValue | null): boolean {
	return raw === 'true' || raw === 'on' || raw === '1';
}

export function parseAndValidateScenarioForm(formData: FormData): ValidationResult {
	const errors: Record<string, string> = {};

	const name = String(formData.get('name') ?? '').trim();
	const location = String(formData.get('location') ?? DEFAULT_WEATHER_PROFILE.location).trim();
	const description = String(formData.get('description') ?? '').trim();
	const rawStatus = String(formData.get('status') ?? 'gespeichert').trim() as ScenarioStatus;

	const pvKwp = parseNumber(formData.get('pvKwp'), 10);
	const batteryCapacityKwh = parseNumber(formData.get('batteryCapacityKwh'), 12);
	const batterySocPercent = parseNumber(formData.get('batterySocPercent'), 64);
	const baseLoadKw = parseNumber(formData.get('baseLoadKw'), 1.2);

	if (name.length < 2) {
		errors.name = 'Bitte gib einen Szenario-Namen mit mindestens 2 Zeichen ein.';
	} else if (name.length > 80) {
		errors.name = 'Der Szenario-Name darf maximal 80 Zeichen lang sein.';
	}

	if (location.length < 2) {
		errors.location = 'Bitte gib einen Standort an (z. B. Zürich, Schweiz).';
	} else if (location.length > 80) {
		errors.location = 'Der Standort darf maximal 80 Zeichen lang sein.';
	}

	if (description.length > 300) {
		errors.description = 'Die Notiz darf maximal 300 Zeichen lang sein.';
	}

	if (!VALID_STATUSES.includes(rawStatus)) {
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

	if (Object.keys(errors).length > 0) {
		return { valid: false, errors };
	}

	return {
		valid: true,
		errors: {},
		data: {
			name,
			location,
			description,
			status: rawStatus,
			config: {
				pvKwp,
				batteryCapacityKwh,
				batterySocPercent,
				baseLoadKw,
				consumers: {
					light: parseBool(formData.get('consumer_light')),
					cooking: parseBool(formData.get('consumer_cooking')),
					washingMachine: parseBool(formData.get('consumer_washingMachine')),
					evCharging: parseBool(formData.get('consumer_evCharging'))
				}
			}
		}
	};
}
