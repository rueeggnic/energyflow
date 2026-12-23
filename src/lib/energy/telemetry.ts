import {
	CONFIG_LIMITS,
	DEFAULT_LOCATION,
	type BatteryMode,
	type ConsumerState,
	type EnergySystemConfig
} from '#lib/energy/types.ts';

export const DEFAULT_SITE_ID = 'demo-zurich';
export const BUCKET_INTERVAL_MINUTES = 5;
export const BUCKET_DURATION_MS = BUCKET_INTERVAL_MINUTES * 60 * 1000;

export const TELEMETRY_RANGES = ['6h', '24h', '7d'] as const;
export type TelemetryRange = (typeof TELEMETRY_RANGES)[number];

export const TELEMETRY_RANGE_MS: Record<TelemetryRange, number> = {
	'6h': 6 * 60 * 60 * 1000,
	'24h': 24 * 60 * 60 * 1000,
	'7d': 7 * 24 * 60 * 60 * 1000
};

export const TELEMETRY_SOURCES = ['ui-change', 'heartbeat', 'collector', 'external'] as const;
export type TelemetrySource = (typeof TELEMETRY_SOURCES)[number];

const VALID_BATTERY_MODES: readonly BatteryMode[] = ['idle', 'charging', 'discharging', 'disabled'];
const SITE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/;

export interface TelemetrySampleInput {
	siteId?: string;
	timestamp?: string | number;
	solarKw: number;
	consumptionTotalKw?: number;
	houseConsumptionKw?: number;
	evChargerKw?: number;
	batteryKwh: number;
	batteryCapacityKwh?: number;
	batterySocPercent?: number;
	batteryPowerKw?: number;
	batteryMode?: BatteryMode;
	gridKw?: number;
	gridImportKw?: number;
	autarkyPct?: number;
	pvKwp?: number;
	baseLoadKw?: number;
	location?: string;
	latitude?: number;
	longitude?: number;
	consumers?: ConsumerState;
	source?: TelemetrySource;
}

export interface NormalizedTelemetrySample {
	siteId: string;
	timestamp: Date;
	solarKw: number;
	consumptionTotalKw: number;
	houseConsumptionKw?: number;
	evChargerKw?: number;
	batteryKwh: number;
	batteryCapacityKwh?: number;
	batterySocPercent?: number;
	batteryPowerKw?: number;
	batteryMode?: BatteryMode;
	gridKw?: number;
	gridImportKw?: number;
	autarkyPct?: number;
	pvKwp?: number;
	baseLoadKw?: number;
	location?: string;
	latitude?: number;
	longitude?: number;
	consumers?: ConsumerState;
	source: TelemetrySource;
}

export interface TelemetryLiveState {
	siteId: string;
	config: EnergySystemConfig;
	batteryKwh: number;
	location: string;
	latitude: number;
	longitude: number;
	lastBucketStart: string;
	lastTickAt: string;
	updatedAt: string;
	resetAt?: string;
}

export type TelemetryResetReason = 'pv-change' | 'location-change' | 'manual';

export interface TelemetryResetInput {
	siteId?: string;
	reason?: TelemetryResetReason;
	config: EnergySystemConfig;
	location: string;
	latitude?: number;
	longitude?: number;
}

export interface NormalizedTelemetryResetInput {
	siteId: string;
	reason: TelemetryResetReason;
	config: EnergySystemConfig;
	location: string;
	latitude: number;
	longitude: number;
}

export interface TelemetryResetResponse {
	ok: boolean;
	siteId: string;
	reason: TelemetryResetReason;
	deletedSamples: number;
	deletedBuckets: number;
	resetAt: string;
	state: TelemetryLiveState;
	sample: TelemetrySampleDTO;
}

export interface TelemetryTickResponse {
	ok: boolean;
	skipped: boolean;
	siteId: string;
	timestamp: string;
	bucketStart: string;
	sampleCount: number;
	state: TelemetryLiveState;
	sample: TelemetrySampleDTO;
}

export interface TelemetrySampleDTO {
	siteId: string;
	timestamp: string;
	solarKw: number;
	consumptionTotalKw: number;
	houseConsumptionKw?: number;
	evChargerKw?: number;
	batteryKwh: number;
	batteryCapacityKwh?: number;
	batterySocPercent?: number;
	batteryPowerKw?: number;
	batteryMode?: BatteryMode;
	gridKw?: number;
	gridImportKw?: number;
	autarkyPct?: number;
	pvKwp?: number;
	baseLoadKw?: number;
	location?: string;
	source: TelemetrySource;
}

export interface TelemetryBucket5m {
	siteId: string;
	bucketStart: string;
	bucketEnd: string;
	solarKwAvg: number;
	consumptionTotalKwAvg: number;
	batteryKwhAvg: number;
	batteryKwhLast: number;
	batteryCapacityKwhLast?: number;
	evChargerKwAvg?: number;
	gridKwAvg?: number;
	sampleCount: number;
	lastSampleAt: string;
}

export interface TelemetryIngestResponse {
	ok: boolean;
	deduplicated: boolean;
	siteId: string;
	timestamp: string;
	bucketStart: string;
	sampleCount: number;
	syncedAt: string;
}

export interface TelemetryLatestResponse {
	configured: boolean;
	connected: boolean;
	siteId: string;
	syncedAt: string;
	sample: TelemetrySampleDTO | null;
	state?: TelemetryLiveState | null;
	error?: string;
}

export interface TelemetrySeriesResponse {
	configured: boolean;
	connected: boolean;
	siteId: string;
	range: TelemetryRange;
	interval: '5m';
	from: string;
	to: string;
	syncedAt: string;
	buckets: TelemetryBucket5m[];
	error?: string;
}

export interface TelemetryValidationResult {
	valid: boolean;
	errors: Record<string, string>;
	data?: NormalizedTelemetrySample;
}

export function round2(value: number): number {
	const rounded = Math.round(value * 100) / 100;
	return Object.is(rounded, -0) ? 0 : rounded;
}

export function floorTo5MinuteUtc(date: Date): Date {
	const flooredMs = Math.floor(date.getTime() / BUCKET_DURATION_MS) * BUCKET_DURATION_MS;
	return new Date(flooredMs);
}

export function msUntilNext5MinuteBoundary(now: Date = new Date()): number {
	const elapsed = now.getTime() % BUCKET_DURATION_MS;
	const remaining = BUCKET_DURATION_MS - elapsed;
	return remaining > 0 ? remaining : BUCKET_DURATION_MS;
}

export function isValidTelemetryRange(value: string | null | undefined): value is TelemetryRange {
	return Boolean(value && (TELEMETRY_RANGES as readonly string[]).includes(value));
}

export function sanitizeSiteId(
	raw: string | null | undefined,
	fallback: string = DEFAULT_SITE_ID
): string {
	const trimmed = raw?.trim();
	if (trimmed && SITE_ID_PATTERN.test(trimmed)) {
		return trimmed;
	}
	return fallback;
}

function readOptionalFiniteNumber(
	record: Record<string, unknown>,
	key: string,
	min: number,
	max: number,
	errors: Record<string, string>,
	label: string
): number | undefined {
	const value = record[key];
	if (value === undefined || value === null || value === '') {
		return undefined;
	}
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		errors[key] = `${label} muss eine gültige Zahl sein.`;
		return undefined;
	}
	if (value < min || value > max) {
		errors[key] = `${label} muss zwischen ${min} und ${max} liegen.`;
		return undefined;
	}
	return round2(value);
}

export function validateTelemetryIngestPayload(
	raw: unknown,
	defaultSiteId: string = DEFAULT_SITE_ID
): TelemetryValidationResult {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		return {
			valid: false,
			errors: { body: 'Ungültige JSON-Payload: Objekt erwartet.' }
		};
	}

	const record = raw as Record<string, unknown>;
	const errors: Record<string, string> = {};

	let siteId = defaultSiteId;
	if (record.siteId !== undefined && record.siteId !== null && record.siteId !== '') {
		if (typeof record.siteId !== 'string' || !SITE_ID_PATTERN.test(record.siteId.trim())) {
			errors.siteId =
				'siteId darf nur Buchstaben, Zahlen sowie . _ : - enthalten (max. 64 Zeichen).';
		} else {
			siteId = record.siteId.trim();
		}
	}

	let timestamp = new Date();
	if (record.timestamp !== undefined && record.timestamp !== null && record.timestamp !== '') {
		const parsed =
			typeof record.timestamp === 'number' || typeof record.timestamp === 'string'
				? new Date(record.timestamp)
				: new Date(Number.NaN);
		const nowMs = Date.now();
		if (Number.isNaN(parsed.getTime())) {
			errors.timestamp = 'timestamp muss ein gültiger ISO-8601-Zeitstempel oder Unix-Wert sein.';
		} else if (parsed.getTime() > nowMs + 5 * 60 * 1000) {
			errors.timestamp = 'timestamp darf nicht mehr als 5 Minuten in der Zukunft liegen.';
		} else if (parsed.getTime() < nowMs - 365 * 24 * 60 * 60 * 1000) {
			errors.timestamp = 'timestamp liegt zu weit in der Vergangenheit (max. 365 Tage).';
		} else {
			timestamp = parsed;
		}
	}

	const solarKw = readOptionalFiniteNumber(record, 'solarKw', 0, 100, errors, 'solarKw');
	if (solarKw === undefined && !errors.solarKw) {
		errors.solarKw = 'solarKw ist ein Pflichtfeld (0–100 kW).';
	}

	const batteryKwh = readOptionalFiniteNumber(record, 'batteryKwh', 0, 200, errors, 'batteryKwh');
	if (batteryKwh === undefined && !errors.batteryKwh) {
		errors.batteryKwh = 'batteryKwh ist ein Pflichtfeld (0–200 kWh).';
	}

	const houseConsumptionKw = readOptionalFiniteNumber(
		record,
		'houseConsumptionKw',
		0,
		100,
		errors,
		'houseConsumptionKw'
	);
	const evChargerKw = readOptionalFiniteNumber(record, 'evChargerKw', 0, 50, errors, 'evChargerKw');
	const rawTotalConsumption = readOptionalFiniteNumber(
		record,
		'consumptionTotalKw',
		0,
		150,
		errors,
		'consumptionTotalKw'
	);

	// Konsistente Berechnung von consumptionTotalKw:
	// Wenn houseConsumptionKw bekannt ist, wird house + evCharger als konsistente Summe geprüft/verwendet.
	let consumptionTotalKw: number | undefined = rawTotalConsumption;
	if (houseConsumptionKw !== undefined) {
		const computedTotal = round2(houseConsumptionKw + (evChargerKw ?? 0));
		if (consumptionTotalKw === undefined) {
			consumptionTotalKw = computedTotal;
		} else if (Math.abs(consumptionTotalKw - computedTotal) > 0.15) {
			consumptionTotalKw = computedTotal;
		}
	}
	if (consumptionTotalKw === undefined && !errors.consumptionTotalKw) {
		errors.consumptionTotalKw = 'consumptionTotalKw ist ein Pflichtfeld (0–150 kW).';
	}

	const batteryCapacityKwh = readOptionalFiniteNumber(
		record,
		'batteryCapacityKwh',
		0,
		200,
		errors,
		'batteryCapacityKwh'
	);
	if (
		batteryCapacityKwh !== undefined &&
		batteryKwh !== undefined &&
		batteryKwh > batteryCapacityKwh + 0.1
	) {
		errors.batteryKwh = 'batteryKwh darf batteryCapacityKwh nicht überschreiten.';
	}

	const batterySocPercent = readOptionalFiniteNumber(
		record,
		'batterySocPercent',
		0,
		100,
		errors,
		'batterySocPercent'
	);
	const batteryPowerKw = readOptionalFiniteNumber(
		record,
		'batteryPowerKw',
		-50,
		50,
		errors,
		'batteryPowerKw'
	);

	let batteryMode: BatteryMode | undefined;
	if (record.batteryMode !== undefined && record.batteryMode !== null && record.batteryMode !== '') {
		if (
			typeof record.batteryMode === 'string' &&
			(VALID_BATTERY_MODES as readonly string[]).includes(record.batteryMode)
		) {
			batteryMode = record.batteryMode as BatteryMode;
		} else {
			errors.batteryMode = 'Ungültiger batteryMode.';
		}
	}

	const gridKw = readOptionalFiniteNumber(record, 'gridKw', -150, 150, errors, 'gridKw');
	const gridImportKw = readOptionalFiniteNumber(
		record,
		'gridImportKw',
		0,
		150,
		errors,
		'gridImportKw'
	);
	const autarkyPct = readOptionalFiniteNumber(record, 'autarkyPct', 0, 100, errors, 'autarkyPct');
	const pvKwp = readOptionalFiniteNumber(record, 'pvKwp', 0, 100, errors, 'pvKwp');
	const baseLoadKw = readOptionalFiniteNumber(record, 'baseLoadKw', 0, 50, errors, 'baseLoadKw');

	let location: string | undefined;
	if (record.location !== undefined && record.location !== null && record.location !== '') {
		if (typeof record.location !== 'string' || record.location.trim().length > 80) {
			errors.location = 'location darf maximal 80 Zeichen lang sein.';
		} else {
			location = record.location.trim();
		}
	}

	const latitude = readOptionalFiniteNumber(record, 'latitude', -90, 90, errors, 'latitude');
	const longitude = readOptionalFiniteNumber(record, 'longitude', -180, 180, errors, 'longitude');

	let consumers: ConsumerState | undefined;
	if (record.consumers !== undefined && record.consumers !== null) {
		if (typeof record.consumers === 'object' && !Array.isArray(record.consumers)) {
			const c = record.consumers as Record<string, unknown>;
			consumers = {
				light: Boolean(c.light),
				cooking: Boolean(c.cooking),
				washingMachine: Boolean(c.washingMachine),
				evCharging: Boolean(c.evCharging)
			};
		} else {
			errors.consumers = 'consumers muss ein Objekt sein.';
		}
	}

	let source: TelemetrySource = 'external';
	if (record.source !== undefined && record.source !== null && record.source !== '') {
		if (
			typeof record.source === 'string' &&
			(TELEMETRY_SOURCES as readonly string[]).includes(record.source)
		) {
			source = record.source as TelemetrySource;
		} else {
			errors.source = `Ungültige source. Erlaubt: ${TELEMETRY_SOURCES.join(', ')}.`;
		}
	}

	if (
		Object.keys(errors).length > 0 ||
		solarKw === undefined ||
		consumptionTotalKw === undefined ||
		batteryKwh === undefined
	) {
		return { valid: false, errors };
	}

	const derivedGridImportKw =
		gridImportKw !== undefined
			? gridImportKw
			: gridKw !== undefined
				? round2(gridKw < 0 ? Math.abs(gridKw) : 0)
				: undefined;

	return {
		valid: true,
		errors: {},
		data: {
			siteId,
			timestamp,
			solarKw,
			consumptionTotalKw,
			houseConsumptionKw,
			evChargerKw,
			batteryKwh,
			batteryCapacityKwh,
			batterySocPercent,
			batteryPowerKw,
			batteryMode,
			gridKw,
			gridImportKw: derivedGridImportKw,
			autarkyPct,
			pvKwp,
			baseLoadKw,
			location,
			latitude,
			longitude,
			consumers,
			source
		}
	};
}

const VALID_RESET_REASONS: readonly TelemetryResetReason[] = [
	'pv-change',
	'location-change',
	'manual'
];

export interface TelemetryResetValidationResult {
	valid: boolean;
	errors: Record<string, string>;
	data?: NormalizedTelemetryResetInput;
}

export function validateTelemetryResetPayload(
	raw: unknown,
	defaultSiteId: string = DEFAULT_SITE_ID
): TelemetryResetValidationResult {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		return {
			valid: false,
			errors: { body: 'Ungültige JSON-Payload: Objekt erwartet.' }
		};
	}

	const record = raw as Record<string, unknown>;
	const errors: Record<string, string> = {};

	let siteId = defaultSiteId;
	if (record.siteId !== undefined && record.siteId !== null && record.siteId !== '') {
		if (typeof record.siteId !== 'string' || !SITE_ID_PATTERN.test(record.siteId.trim())) {
			errors.siteId = 'Ungültige siteId.';
		} else {
			siteId = record.siteId.trim();
		}
	}

	let reason: TelemetryResetReason = 'manual';
	if (record.reason !== undefined && record.reason !== null && record.reason !== '') {
		if (
			typeof record.reason === 'string' &&
			(VALID_RESET_REASONS as readonly string[]).includes(record.reason)
		) {
			reason = record.reason as TelemetryResetReason;
		} else {
			errors.reason = 'Ungültiger Reset-Grund.';
		}
	}

	const rawLocation = typeof record.location === 'string' ? record.location.trim() : '';
	if (rawLocation.length < 2 || rawLocation.length > 80) {
		errors.location = 'Standort muss zwischen 2 und 80 Zeichen lang sein.';
	}

	const latRaw = record.latitude;
	const lonRaw = record.longitude;
	const latitude =
		typeof latRaw === 'number' && Number.isFinite(latRaw) && latRaw >= -90 && latRaw <= 90
			? Math.round(latRaw * 10000) / 10000
			: DEFAULT_LOCATION.latitude;
	const longitude =
		typeof lonRaw === 'number' && Number.isFinite(lonRaw) && lonRaw >= -180 && lonRaw <= 180
			? Math.round(lonRaw * 10000) / 10000
			: DEFAULT_LOCATION.longitude;

	const rawConfig = record.config;
	if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
		errors.config = 'config ist erforderlich.';
		return { valid: false, errors };
	}

	const cfg = rawConfig as Record<string, unknown>;
	const pvKwp = readOptionalFiniteNumber(
		cfg,
		'pvKwp',
		CONFIG_LIMITS.pvKwp.min,
		CONFIG_LIMITS.pvKwp.max,
		errors,
		'pvKwp'
	);
	const batteryCapacityKwh = readOptionalFiniteNumber(
		cfg,
		'batteryCapacityKwh',
		CONFIG_LIMITS.batteryCapacityKwh.min,
		CONFIG_LIMITS.batteryCapacityKwh.max,
		errors,
		'batteryCapacityKwh'
	);
	const batterySocPercent = readOptionalFiniteNumber(
		cfg,
		'batterySocPercent',
		CONFIG_LIMITS.batterySocPercent.min,
		CONFIG_LIMITS.batterySocPercent.max,
		errors,
		'batterySocPercent'
	);
	const batteryStoredKwh = readOptionalFiniteNumber(
		cfg,
		'batteryStoredKwh',
		0,
		CONFIG_LIMITS.batteryCapacityKwh.max,
		errors,
		'batteryStoredKwh'
	);
	const baseLoadKw = readOptionalFiniteNumber(
		cfg,
		'baseLoadKw',
		CONFIG_LIMITS.baseLoadKw.min,
		CONFIG_LIMITS.baseLoadKw.max,
		errors,
		'baseLoadKw'
	);
	const evChargingKw = readOptionalFiniteNumber(
		cfg,
		'evChargingKw',
		CONFIG_LIMITS.evChargingKw.min,
		CONFIG_LIMITS.evChargingKw.max,
		errors,
		'evChargingKw'
	);

	if (pvKwp === undefined && !errors.pvKwp) errors.pvKwp = 'pvKwp fehlt.';
	if (batteryCapacityKwh === undefined && !errors.batteryCapacityKwh) {
		errors.batteryCapacityKwh = 'batteryCapacityKwh fehlt.';
	}
	if (batterySocPercent === undefined && !errors.batterySocPercent) {
		errors.batterySocPercent = 'batterySocPercent fehlt.';
	}
	if (baseLoadKw === undefined && !errors.baseLoadKw) errors.baseLoadKw = 'baseLoadKw fehlt.';

	const rawConsumers = (cfg.consumers ?? {}) as Record<string, unknown>;
	const normalizedEvKw = Math.round(evChargingKw ?? 0);
	const evActive = Boolean(rawConsumers.evCharging) && normalizedEvKw > 0;

	if (
		Object.keys(errors).length > 0 ||
		pvKwp === undefined ||
		batteryCapacityKwh === undefined ||
		batterySocPercent === undefined ||
		baseLoadKw === undefined
	) {
		return { valid: false, errors };
	}

	return {
		valid: true,
		errors: {},
		data: {
			siteId,
			reason,
			location: rawLocation,
			latitude,
			longitude,
			config: {
				pvKwp,
				batteryCapacityKwh,
				batterySocPercent: Math.round(batterySocPercent),
				batteryStoredKwh:
					batteryStoredKwh !== undefined
						? Math.min(batteryCapacityKwh, Math.max(0, batteryStoredKwh))
						: round2((batteryCapacityKwh * batterySocPercent) / 100),
				baseLoadKw,
				evChargingKw: evActive ? normalizedEvKw : 0,
				consumers: {
					light: Boolean(rawConsumers.light),
					cooking: Boolean(rawConsumers.cooking),
					washingMachine: Boolean(rawConsumers.washingMachine),
					evCharging: evActive
				}
			}
		}
	};
}

export function formatZurichTime(
	input: string | Date,
	options: { withDate?: boolean; withSeconds?: boolean } = {}
): string {
	const date = input instanceof Date ? input : new Date(input);
	if (Number.isNaN(date.getTime())) return '–';

	const formatOptions: Intl.DateTimeFormatOptions = {
		timeZone: 'Europe/Zurich',
		hour: '2-digit',
		minute: '2-digit'
	};

	if (options.withSeconds) {
		formatOptions.second = '2-digit';
	}
	if (options.withDate) {
		formatOptions.day = '2-digit';
		formatOptions.month = '2-digit';
	}

	return new Intl.DateTimeFormat('de-CH', formatOptions).format(date);
}

export function formatZurichBucketRange(bucketStartIso: string, withDate = false): string {
	const start = new Date(bucketStartIso);
	if (Number.isNaN(start.getTime())) return '–';
	const end = new Date(start.getTime() + BUCKET_DURATION_MS);

	const startTime = formatZurichTime(start, { withDate });
	const endTime = formatZurichTime(end);
	return `${startTime}–${endTime} Uhr`;
}
