import type { Collection, Db, Document } from 'mongodb';
import { TELEMETRY_DEFAULT_SITE_ID } from '$app/env/private';
import {
	calculateEnergyFlow,
	resolveBatteryStoredKwh,
	stepBattery5Minutes
} from '#lib/energy/calculator.ts';
import {
	BUCKET_DURATION_MS,
	DEFAULT_SITE_ID,
	TELEMETRY_RANGE_MS,
	floorTo5MinuteUtc,
	round2,
	sanitizeSiteId,
	type NormalizedTelemetryResetInput,
	type NormalizedTelemetrySample,
	type TelemetryBucket5m,
	type TelemetryIngestResponse,
	type TelemetryLatestResponse,
	type TelemetryLiveState,
	type TelemetryRange,
	type TelemetryResetResponse,
	type TelemetrySampleDTO,
	type TelemetrySeriesResponse,
	type TelemetrySource,
	type TelemetryTickResponse
} from '#lib/energy/telemetry.ts';
import {
	CONFIG_LIMITS,
	DEFAULT_LOCATION,
	createDefaultConfig,
	type BatteryMode,
	type EnergySystemConfig
} from '#lib/energy/types.ts';
import { getDb, isDatabaseConfigured } from '#lib/server/db.ts';
import { getCurrentWeather } from '#lib/server/weather.ts';

export const RAW_SAMPLES_COLLECTION = 'energy_samples_raw';
export const BUCKETS_5M_COLLECTION = 'energy_buckets_5m';
export const LIVE_STATE_COLLECTION = 'energy_live_state';

const RAW_RETENTION_SECONDS = 30 * 24 * 60 * 60; // 30 Tage
const HEARTBEAT_DEDUP_WINDOW_MS = 50_000; // 50 s Cooldown gegen Tab-Duplikate
const UI_IDENTICAL_DEDUP_WINDOW_MS = 1_500; // 1.5 s gegen doppelte UI-Events
const MAX_CATCHUP_BUCKETS = 288; // Max. 24h (288 x 5 Min) Nachholschritte

declare global {
	var __entraikTelemetryInitPromise: Promise<void> | undefined;
}

interface RawSampleDocument {
	timestamp: Date;
	siteId: string;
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

interface Bucket5mDocument {
	siteId: string;
	bucketStart: Date;
	bucketEnd: Date;
	solarKwSum: number;
	solarKwAvg: number;
	consumptionTotalKwSum: number;
	consumptionTotalKwAvg: number;
	batteryKwhSum: number;
	batteryKwhAvg: number;
	batteryKwhLast: number;
	batteryCapacityKwhLast?: number;
	evChargerKwSum: number;
	evChargerSampleCount: number;
	evChargerKwAvg?: number;
	gridKwSum: number;
	gridSampleCount: number;
	gridKwAvg?: number;
	sampleCount: number;
	lastSampleAt: Date;
	updatedAt: Date;
}

interface LiveStateDocument {
	siteId: string;
	config: EnergySystemConfig;
	batteryKwh: number;
	location: string;
	latitude: number;
	longitude: number;
	lastBucketStart: Date;
	lastTickAt: Date;
	updatedAt: Date;
	resetAt?: Date;
}

function round3(value: number): number {
	const rounded = Math.round(value * 1000) / 1000;
	return Object.is(rounded, -0) ? 0 : rounded;
}

export function getDefaultSiteId(): string {
	return sanitizeSiteId(TELEMETRY_DEFAULT_SITE_ID, DEFAULT_SITE_ID);
}

async function initTelemetryCollections(db: Db): Promise<void> {
	const existing = await db.listCollections({}, { nameOnly: true }).toArray();
	const existingNames = new Set(existing.map((item) => item.name));

	if (!existingNames.has(RAW_SAMPLES_COLLECTION)) {
		try {
			await db.createCollection(RAW_SAMPLES_COLLECTION, {
				timeseries: {
					timeField: 'timestamp',
					metaField: 'siteId',
					granularity: 'minutes'
				},
				expireAfterSeconds: RAW_RETENTION_SECONDS
			});
		} catch (error) {
			const code = (error as { code?: number } | null)?.code;
			if (code !== 48) {
				try {
					await db.createCollection(RAW_SAMPLES_COLLECTION);
				} catch (fallbackErr) {
					const fallbackCode = (fallbackErr as { code?: number } | null)?.code;
					if (fallbackCode !== 48) {
						throw fallbackErr;
					}
				}
			}
		}
	}

	await db
		.collection(RAW_SAMPLES_COLLECTION)
		.createIndex({ siteId: 1, timestamp: -1 }, { name: 'idx_raw_site_timestamp' });

	await db
		.collection(BUCKETS_5M_COLLECTION)
		.createIndex({ siteId: 1, bucketStart: 1 }, { unique: true, name: 'uniq_site_bucket_5m' });

	await db
		.collection(LIVE_STATE_COLLECTION)
		.createIndex({ siteId: 1 }, { unique: true, name: 'uniq_live_state_site' });
}

export async function ensureTelemetryCollections(db?: Db): Promise<Db> {
	const database = db ?? (await getDb());

	if (!globalThis.__entraikTelemetryInitPromise) {
		globalThis.__entraikTelemetryInitPromise = initTelemetryCollections(database).catch((err) => {
			globalThis.__entraikTelemetryInitPromise = undefined;
			throw err;
		});
	}

	await globalThis.__entraikTelemetryInitPromise;
	return database;
}

async function getRawCollection(db?: Db): Promise<Collection<RawSampleDocument>> {
	const database = await ensureTelemetryCollections(db);
	return database.collection<RawSampleDocument>(RAW_SAMPLES_COLLECTION);
}

async function getBucketsCollection(db?: Db): Promise<Collection<Bucket5mDocument>> {
	const database = await ensureTelemetryCollections(db);
	return database.collection<Bucket5mDocument>(BUCKETS_5M_COLLECTION);
}

async function getLiveStateCollection(db?: Db): Promise<Collection<LiveStateDocument>> {
	const database = await ensureTelemetryCollections(db);
	return database.collection<LiveStateDocument>(LIVE_STATE_COLLECTION);
}

function toSampleDTO(doc: RawSampleDocument): TelemetrySampleDTO {
	return {
		siteId: doc.siteId,
		timestamp: doc.timestamp.toISOString(),
		solarKw: round2(doc.solarKw),
		consumptionTotalKw: round2(doc.consumptionTotalKw),
		houseConsumptionKw:
			typeof doc.houseConsumptionKw === 'number' ? round2(doc.houseConsumptionKw) : undefined,
		evChargerKw: typeof doc.evChargerKw === 'number' ? round2(doc.evChargerKw) : undefined,
		batteryKwh: round2(doc.batteryKwh),
		batteryCapacityKwh:
			typeof doc.batteryCapacityKwh === 'number' ? round2(doc.batteryCapacityKwh) : undefined,
		batterySocPercent:
			typeof doc.batterySocPercent === 'number' ? round2(doc.batterySocPercent) : undefined,
		batteryPowerKw:
			typeof doc.batteryPowerKw === 'number' ? round2(doc.batteryPowerKw) : undefined,
		batteryMode: doc.batteryMode,
		gridKw: typeof doc.gridKw === 'number' ? round2(doc.gridKw) : undefined,
		gridImportKw: typeof doc.gridImportKw === 'number' ? round2(doc.gridImportKw) : undefined,
		autarkyPct: typeof doc.autarkyPct === 'number' ? round2(doc.autarkyPct) : undefined,
		pvKwp: typeof doc.pvKwp === 'number' ? round2(doc.pvKwp) : undefined,
		baseLoadKw: typeof doc.baseLoadKw === 'number' ? round2(doc.baseLoadKw) : undefined,
		location: doc.location,
		source: doc.source
	};
}

function toBucketDTO(doc: Bucket5mDocument): TelemetryBucket5m {
	return {
		siteId: doc.siteId,
		bucketStart: doc.bucketStart.toISOString(),
		bucketEnd: (
			doc.bucketEnd ?? new Date(doc.bucketStart.getTime() + BUCKET_DURATION_MS)
		).toISOString(),
		solarKwAvg: round2(doc.solarKwAvg),
		consumptionTotalKwAvg: round2(doc.consumptionTotalKwAvg),
		batteryKwhAvg: round2(doc.batteryKwhAvg),
		batteryKwhLast: round2(doc.batteryKwhLast),
		batteryCapacityKwhLast:
			typeof doc.batteryCapacityKwhLast === 'number'
				? round2(doc.batteryCapacityKwhLast)
				: undefined,
		evChargerKwAvg:
			typeof doc.evChargerKwAvg === 'number' ? round2(doc.evChargerKwAvg) : undefined,
		gridKwAvg: typeof doc.gridKwAvg === 'number' ? round2(doc.gridKwAvg) : undefined,
		sampleCount: doc.sampleCount,
		lastSampleAt: (doc.lastSampleAt ?? doc.bucketStart).toISOString()
	};
}

function normalizeConfig(
	config?: Partial<EnergySystemConfig>,
	fallbackBatteryKwh?: number
): EnergySystemConfig {
	const defaults = createDefaultConfig();
	const rawEvKw =
		typeof config?.evChargingKw === 'number' && Number.isFinite(config.evChargingKw)
			? Math.min(
					CONFIG_LIMITS.evChargingKw.max,
					Math.max(CONFIG_LIMITS.evChargingKw.min, Math.round(config.evChargingKw))
				)
			: defaults.evChargingKw;
	const evActive = Boolean(config?.consumers?.evCharging) && rawEvKw > 0;

	const batteryCapacityKwh =
		typeof config?.batteryCapacityKwh === 'number' && Number.isFinite(config.batteryCapacityKwh)
			? Math.min(
					CONFIG_LIMITS.batteryCapacityKwh.max,
					Math.max(CONFIG_LIMITS.batteryCapacityKwh.min, config.batteryCapacityKwh)
				)
			: defaults.batteryCapacityKwh;

	const rawSoc =
		typeof config?.batterySocPercent === 'number' && Number.isFinite(config.batterySocPercent)
			? Math.min(
					CONFIG_LIMITS.batterySocPercent.max,
					Math.max(CONFIG_LIMITS.batterySocPercent.min, Math.round(config.batterySocPercent))
				)
			: defaults.batterySocPercent;

	const candidateKwh =
		typeof config?.batteryStoredKwh === 'number' && Number.isFinite(config.batteryStoredKwh)
			? config.batteryStoredKwh
			: typeof fallbackBatteryKwh === 'number' && Number.isFinite(fallbackBatteryKwh)
				? fallbackBatteryKwh
				: (batteryCapacityKwh * rawSoc) / 100;

	const batteryStoredKwh =
		batteryCapacityKwh <= 0 ? 0 : round3(Math.min(batteryCapacityKwh, Math.max(0, candidateKwh)));
	const batterySocPercent =
		batteryCapacityKwh <= 0
			? rawSoc
			: Math.min(100, Math.max(0, Math.round((batteryStoredKwh / batteryCapacityKwh) * 100)));

	return {
		pvKwp:
			typeof config?.pvKwp === 'number' && Number.isFinite(config.pvKwp)
				? Math.min(CONFIG_LIMITS.pvKwp.max, Math.max(CONFIG_LIMITS.pvKwp.min, config.pvKwp))
				: defaults.pvKwp,
		batteryCapacityKwh,
		batterySocPercent,
		batteryStoredKwh,
		baseLoadKw:
			typeof config?.baseLoadKw === 'number' && Number.isFinite(config.baseLoadKw)
				? Math.min(
						CONFIG_LIMITS.baseLoadKw.max,
						Math.max(CONFIG_LIMITS.baseLoadKw.min, round2(config.baseLoadKw))
					)
				: defaults.baseLoadKw,
		evChargingKw: evActive ? rawEvKw : 0,
		consumers: {
			light: Boolean(config?.consumers?.light),
			cooking: Boolean(config?.consumers?.cooking),
			washingMachine: Boolean(config?.consumers?.washingMachine),
			evCharging: evActive
		}
	};
}

function toLiveStateDTO(doc: LiveStateDocument): TelemetryLiveState {
	const config = normalizeConfig(doc.config, doc.batteryKwh);
	const batteryKwh = resolveBatteryStoredKwh(config);
	const lastTick = doc.lastTickAt ?? doc.updatedAt;
	const lastBucket = doc.lastBucketStart ?? floorTo5MinuteUtc(lastTick);

	return {
		siteId: doc.siteId,
		config,
		batteryKwh,
		location: doc.location || DEFAULT_LOCATION.label,
		latitude:
			typeof doc.latitude === 'number' && Number.isFinite(doc.latitude)
				? doc.latitude
				: DEFAULT_LOCATION.latitude,
		longitude:
			typeof doc.longitude === 'number' && Number.isFinite(doc.longitude)
				? doc.longitude
				: DEFAULT_LOCATION.longitude,
		lastBucketStart: lastBucket.toISOString(),
		lastTickAt: lastTick.toISOString(),
		updatedAt: doc.updatedAt.toISOString(),
		resetAt: doc.resetAt?.toISOString()
	};
}

export async function getLiveState(siteId?: string): Promise<TelemetryLiveState | null> {
	if (!isDatabaseConfigured()) return null;
	const resolvedSiteId = sanitizeSiteId(siteId, getDefaultSiteId());
	const collection = await getLiveStateCollection();
	const doc = await collection.findOne({ siteId: resolvedSiteId });
	return doc ? toLiveStateDTO(doc) : null;
}

async function ensureLiveStateDocument(db: Db, siteId: string): Promise<LiveStateDocument> {
	const collection = await getLiveStateCollection(db);
	const existing = await collection.findOne({ siteId });
	if (existing) {
		// Migration älterer Live-State-Dokumente ohne batteryKwh / lastBucketStart
		if (
			typeof existing.batteryKwh !== 'number' ||
			!(existing.lastBucketStart instanceof Date)
		) {
			const normalized = normalizeConfig(existing.config, existing.batteryKwh);
			const batteryKwh = resolveBatteryStoredKwh(normalized);
			const lastBucketStart = floorTo5MinuteUtc(existing.lastTickAt ?? existing.updatedAt ?? new Date());
			await collection.updateOne(
				{ siteId },
				{ $set: { config: normalized, batteryKwh, lastBucketStart } }
			);
			return { ...existing, config: normalized, batteryKwh, lastBucketStart };
		}
		return existing;
	}

	const rawCollection = await getRawCollection(db);
	const latestRaw = await rawCollection.findOne({ siteId }, { sort: { timestamp: -1 } });
	const now = new Date();
	const defaults = createDefaultConfig();

	const initialConfig = normalizeConfig(
		{
			pvKwp: latestRaw?.pvKwp ?? defaults.pvKwp,
			batteryCapacityKwh: latestRaw?.batteryCapacityKwh ?? defaults.batteryCapacityKwh,
			batterySocPercent: latestRaw?.batterySocPercent ?? defaults.batterySocPercent,
			batteryStoredKwh: latestRaw?.batteryKwh,
			baseLoadKw: latestRaw?.baseLoadKw ?? defaults.baseLoadKw,
			evChargingKw: latestRaw?.evChargerKw ?? defaults.evChargingKw,
			consumers: {
				light: false,
				cooking: false,
				washingMachine: false,
				evCharging: (latestRaw?.evChargerKw ?? 0) > 0
			}
		},
		latestRaw?.batteryKwh
	);
	const batteryKwh = resolveBatteryStoredKwh(initialConfig);
	const tickTime = latestRaw?.timestamp ?? now;

	const initialDoc: LiveStateDocument = {
		siteId,
		config: initialConfig,
		batteryKwh,
		location: latestRaw?.location || DEFAULT_LOCATION.label,
		latitude: DEFAULT_LOCATION.latitude,
		longitude: DEFAULT_LOCATION.longitude,
		lastBucketStart: floorTo5MinuteUtc(tickTime),
		lastTickAt: tickTime,
		updatedAt: now
	};

	await collection.updateOne({ siteId }, { $setOnInsert: initialDoc }, { upsert: true });
	return (await collection.findOne({ siteId })) ?? initialDoc;
}

async function syncLiveStateFromSample(db: Db, sample: NormalizedTelemetrySample): Promise<void> {
	if (sample.source !== 'ui-change' && sample.source !== 'heartbeat') return;

	const collection = await getLiveStateCollection(db);
	const existing = await collection.findOne({ siteId: sample.siteId });

	if (!existing) {
		const initialConfig = normalizeConfig(
			{
				pvKwp: sample.pvKwp,
				batteryCapacityKwh: sample.batteryCapacityKwh,
				batterySocPercent: sample.batterySocPercent,
				batteryStoredKwh: sample.batteryKwh,
				baseLoadKw: sample.baseLoadKw,
				evChargingKw: sample.evChargerKw,
				consumers: sample.consumers ?? {
					light: false,
					cooking: false,
					washingMachine: false,
					evCharging: (sample.evChargerKw ?? 0) > 0
				}
			},
			sample.batteryKwh
		);
		const doc: LiveStateDocument = {
			siteId: sample.siteId,
			config: initialConfig,
			batteryKwh: resolveBatteryStoredKwh(initialConfig),
			location: sample.location || DEFAULT_LOCATION.label,
			latitude: sample.latitude ?? DEFAULT_LOCATION.latitude,
			longitude: sample.longitude ?? DEFAULT_LOCATION.longitude,
			lastBucketStart: floorTo5MinuteUtc(sample.timestamp),
			lastTickAt: sample.timestamp,
			updatedAt: new Date()
		};
		await collection.updateOne({ siteId: sample.siteId }, { $setOnInsert: doc }, { upsert: true });
		return;
	}

	if (sample.source !== 'ui-change') {
		return;
	}

	// Bei Verbraucher-/Grundlast-/Kapazitätsänderungen bleibt lastBucketStart unverändert:
	// die Batterie wird weiterhin strikt im 5-Minuten-Takt mit dem neuen Nettofluss berechnet.
	const existingCapacity = existing.config.batteryCapacityKwh;
	const nextCapacity = sample.batteryCapacityKwh ?? existingCapacity;
	let nextBatteryKwh =
		typeof existing.batteryKwh === 'number'
			? existing.batteryKwh
			: resolveBatteryStoredKwh(existing.config);

	if (nextCapacity <= 0) {
		nextBatteryKwh = 0;
	} else if (existingCapacity <= 0 && nextCapacity > 0) {
		// Wenn Speicher neu aktiviert wurde (0 -> >0 kWh), Startstand aus UI übernehmen
		nextBatteryKwh = Math.min(nextCapacity, Math.max(0, sample.batteryKwh));
	} else {
		// Kapazität angepasst: bisherigen exakten Energieinhalt auf neue Kapazität klemmen
		nextBatteryKwh = Math.min(nextCapacity, Math.max(0, nextBatteryKwh));
	}

	const mergedConfig = normalizeConfig(
		{
			pvKwp: sample.pvKwp ?? existing.config.pvKwp,
			batteryCapacityKwh: nextCapacity,
			batterySocPercent:
				nextCapacity <= 0
					? (sample.batterySocPercent ?? existing.config.batterySocPercent)
					: Math.round((nextBatteryKwh / nextCapacity) * 100),
			batteryStoredKwh: nextBatteryKwh,
			baseLoadKw: sample.baseLoadKw ?? existing.config.baseLoadKw,
			evChargingKw: sample.evChargerKw ?? existing.config.evChargingKw,
			consumers: sample.consumers ?? existing.config.consumers
		},
		nextBatteryKwh
	);

	await collection.updateOne(
		{ siteId: sample.siteId },
		{
			$set: {
				config: mergedConfig,
				batteryKwh: resolveBatteryStoredKwh(mergedConfig),
				location: sample.location ?? existing.location,
				latitude: sample.latitude ?? existing.latitude,
				longitude: sample.longitude ?? existing.longitude,
				updatedAt: new Date()
			}
		}
	);
}

function isEssentiallyEqual(a: RawSampleDocument, b: NormalizedTelemetrySample): boolean {
	return (
		Math.abs(a.solarKw - b.solarKw) < 0.05 &&
		Math.abs(a.consumptionTotalKw - b.consumptionTotalKw) < 0.05 &&
		Math.abs(a.batteryKwh - b.batteryKwh) < 0.05 &&
		Math.abs((a.evChargerKw ?? 0) - (b.evChargerKw ?? 0)) < 0.05 &&
		(a.location ?? '') === (b.location ?? '')
	);
}

export async function ingestTelemetrySample(
	sample: NormalizedTelemetrySample,
	options: { skipDedup?: boolean; skipLiveStateSync?: boolean } = {}
): Promise<TelemetryIngestResponse> {
	const db = await ensureTelemetryCollections();
	const rawCollection = await getRawCollection(db);
	const bucketsCollection = await getBucketsCollection(db);

	const bucketStart = floorTo5MinuteUtc(sample.timestamp);
	const bucketEnd = new Date(bucketStart.getTime() + BUCKET_DURATION_MS);
	const now = new Date();

	if (!options.skipLiveStateSync) {
		await syncLiveStateFromSample(db, sample);
	}

	if (!options.skipDedup) {
		const latest = await rawCollection.findOne(
			{ siteId: sample.siteId },
			{ sort: { timestamp: -1 } }
		);

		if (latest) {
			const elapsedMs = sample.timestamp.getTime() - latest.timestamp.getTime();
			const isPassive = sample.source === 'heartbeat' || sample.source === 'collector';
			const shouldDeduplicate =
				(isPassive && elapsedMs >= 0 && elapsedMs < HEARTBEAT_DEDUP_WINDOW_MS) ||
				(sample.source === 'ui-change' &&
					elapsedMs >= 0 &&
					elapsedMs < UI_IDENTICAL_DEDUP_WINDOW_MS &&
					isEssentiallyEqual(latest, sample));

			if (shouldDeduplicate) {
				const existingBucket = await bucketsCollection.findOne({
					siteId: sample.siteId,
					bucketStart: floorTo5MinuteUtc(latest.timestamp)
				});

				return {
					ok: true,
					deduplicated: true,
					siteId: sample.siteId,
					timestamp: latest.timestamp.toISOString(),
					bucketStart: (
						existingBucket?.bucketStart ?? floorTo5MinuteUtc(latest.timestamp)
					).toISOString(),
					sampleCount: existingBucket?.sampleCount ?? 1,
					syncedAt: now.toISOString()
				};
			}
		}
	}

	const rawDoc: RawSampleDocument = {
		timestamp: sample.timestamp,
		siteId: sample.siteId,
		solarKw: sample.solarKw,
		consumptionTotalKw: sample.consumptionTotalKw,
		batteryKwh: sample.batteryKwh,
		source: sample.source
	};

	if (sample.houseConsumptionKw !== undefined) rawDoc.houseConsumptionKw = sample.houseConsumptionKw;
	if (sample.evChargerKw !== undefined) rawDoc.evChargerKw = sample.evChargerKw;
	if (sample.batteryCapacityKwh !== undefined) rawDoc.batteryCapacityKwh = sample.batteryCapacityKwh;
	if (sample.batterySocPercent !== undefined) rawDoc.batterySocPercent = sample.batterySocPercent;
	if (sample.batteryPowerKw !== undefined) rawDoc.batteryPowerKw = sample.batteryPowerKw;
	if (sample.batteryMode !== undefined) rawDoc.batteryMode = sample.batteryMode;
	if (sample.gridKw !== undefined) rawDoc.gridKw = sample.gridKw;
	if (sample.gridImportKw !== undefined) rawDoc.gridImportKw = sample.gridImportKw;
	if (sample.autarkyPct !== undefined) rawDoc.autarkyPct = sample.autarkyPct;
	if (sample.pvKwp !== undefined) rawDoc.pvKwp = sample.pvKwp;
	if (sample.baseLoadKw !== undefined) rawDoc.baseLoadKw = sample.baseLoadKw;
	if (sample.location !== undefined) rawDoc.location = sample.location;

	await rawCollection.insertOne(rawDoc);

	const isNewerSampleCondition: Document = {
		$or: [
			{ $eq: [{ $ifNull: ['$lastSampleAt', null] }, null] },
			{ $gte: [sample.timestamp, '$lastSampleAt'] }
		]
	};

	const hasEv = sample.evChargerKw !== undefined;
	const hasGrid = sample.gridKw !== undefined;

	const pipeline: Document[] = [
		{
			$set: {
				siteId: sample.siteId,
				bucketStart,
				bucketEnd,
				sampleCount: { $add: [{ $ifNull: ['$sampleCount', 0] }, 1] },
				solarKwSum: { $add: [{ $ifNull: ['$solarKwSum', 0] }, sample.solarKw] },
				consumptionTotalKwSum: {
					$add: [{ $ifNull: ['$consumptionTotalKwSum', 0] }, sample.consumptionTotalKw]
				},
				batteryKwhSum: { $add: [{ $ifNull: ['$batteryKwhSum', 0] }, sample.batteryKwh] },
				batteryKwhLast: {
					$cond: [isNewerSampleCondition, sample.batteryKwh, '$batteryKwhLast']
				},
				batteryCapacityKwhLast:
					sample.batteryCapacityKwh !== undefined
						? {
								$cond: [
									isNewerSampleCondition,
									sample.batteryCapacityKwh,
									{ $ifNull: ['$batteryCapacityKwhLast', sample.batteryCapacityKwh] }
								]
							}
						: { $ifNull: ['$batteryCapacityKwhLast', null] },
				evChargerKwSum: {
					$add: [{ $ifNull: ['$evChargerKwSum', 0] }, hasEv ? sample.evChargerKw! : 0]
				},
				evChargerSampleCount: {
					$add: [{ $ifNull: ['$evChargerSampleCount', 0] }, hasEv ? 1 : 0]
				},
				gridKwSum: {
					$add: [{ $ifNull: ['$gridKwSum', 0] }, hasGrid ? sample.gridKw! : 0]
				},
				gridSampleCount: {
					$add: [{ $ifNull: ['$gridSampleCount', 0] }, hasGrid ? 1 : 0]
				},
				lastSampleAt: {
					$cond: [isNewerSampleCondition, sample.timestamp, '$lastSampleAt']
				},
				updatedAt: now
			}
		},
		{
			$set: {
				solarKwAvg: { $round: [{ $divide: ['$solarKwSum', '$sampleCount'] }, 2] },
				consumptionTotalKwAvg: {
					$round: [{ $divide: ['$consumptionTotalKwSum', '$sampleCount'] }, 2]
				},
				batteryKwhAvg: { $round: [{ $divide: ['$batteryKwhSum', '$sampleCount'] }, 2] },
				evChargerKwAvg: {
					$cond: [
						{ $gt: ['$evChargerSampleCount', 0] },
						{ $round: [{ $divide: ['$evChargerKwSum', '$evChargerSampleCount'] }, 2] },
						null
					]
				},
				gridKwAvg: {
					$cond: [
						{ $gt: ['$gridSampleCount', 0] },
						{ $round: [{ $divide: ['$gridKwSum', '$gridSampleCount'] }, 2] },
						null
					]
				}
			}
		}
	];

	const updatedBucket = await bucketsCollection.findOneAndUpdate(
		{ siteId: sample.siteId, bucketStart },
		pipeline,
		{ upsert: true, returnDocument: 'after' }
	);

	return {
		ok: true,
		deduplicated: false,
		siteId: sample.siteId,
		timestamp: sample.timestamp.toISOString(),
		bucketStart: bucketStart.toISOString(),
		sampleCount: updatedBucket?.sampleCount ?? 1,
		syncedAt: now.toISOString()
	};
}

/**
 * Serverseitiger 5-Minuten-Tick (synchron zum Chart-Raster :00, :05, :10, ...):
 * - Prüft atomar, ob mindestens eine neue 5-Minuten-Grenze überschritten wurde (verhindert Doppel-Berechnung).
 * - Führt je vergangenem 5-Minuten-Intervall `stepBattery5Minutes` aus (Laden aus Überschuss,
 *   Entladen mit Wirkungsgrad η = 0.9 bis 0 % / 0.0 kWh).
 * - Persistiert den aktualisierten Speicherstand in `energy_live_state`, `energy_samples_raw` und `energy_buckets_5m`.
 */
export async function runTelemetryTick(
	siteId?: string,
	options: { force?: boolean } = {}
): Promise<TelemetryTickResponse> {
	const resolvedSiteId = sanitizeSiteId(siteId, getDefaultSiteId());
	const db = await ensureTelemetryCollections();
	const stateCollection = await getLiveStateCollection(db);
	const ensuredDoc = await ensureLiveStateDocument(db, resolvedSiteId);

	const now = new Date();
	const currentBucketStart = floorTo5MinuteUtc(now);
	let baseDoc: LiveStateDocument = ensuredDoc;
	let stepsToRun = 0;
	let startBucketMs = currentBucketStart.getTime();

	if (options.force) {
		stepsToRun = 1;
		startBucketMs = currentBucketStart.getTime();
	} else {
		// Atomarer Claim auf die neue 5-Minuten-Grenze -> garantiert höchstens 1 Schritt je 5-Min-Intervall
		const claimed = await stateCollection.findOneAndUpdate(
			{
				siteId: resolvedSiteId,
				lastBucketStart: { $lt: currentBucketStart }
			},
			{
				$set: {
					lastBucketStart: currentBucketStart,
					updatedAt: now
				}
			},
			{ returnDocument: 'before' }
		);

		if (!claimed) {
			const latest = await getLatestTelemetry(resolvedSiteId);
			const liveState = toLiveStateDTO(ensuredDoc);
			const fallbackSummary = calculateEnergyFlow(liveState.config);
			const sample: TelemetrySampleDTO = latest.sample ?? {
				siteId: resolvedSiteId,
				timestamp: now.toISOString(),
				solarKw: fallbackSummary.solarKw,
				consumptionTotalKw: fallbackSummary.totalConsumptionKw,
				batteryKwh: liveState.batteryKwh,
				batteryCapacityKwh: liveState.config.batteryCapacityKwh,
				batterySocPercent: liveState.config.batterySocPercent,
				source: 'collector'
			};

			return {
				ok: true,
				skipped: true,
				siteId: resolvedSiteId,
				timestamp: sample.timestamp,
				bucketStart: currentBucketStart.toISOString(),
				sampleCount: 0,
				state: liveState,
				sample
			};
		}

		baseDoc = claimed;
		const prevBucketMs = floorTo5MinuteUtc(
			claimed.lastBucketStart ?? claimed.lastTickAt ?? claimed.updatedAt
		).getTime();
		const elapsedBuckets = Math.max(
			1,
			Math.floor((currentBucketStart.getTime() - prevBucketMs) / BUCKET_DURATION_MS)
		);
		stepsToRun = Math.min(MAX_CATCHUP_BUCKETS, elapsedBuckets);
		startBucketMs = currentBucketStart.getTime() - (stepsToRun - 1) * BUCKET_DURATION_MS;
	}

	const weather = await getCurrentWeather({
		label: baseDoc.location,
		latitude: baseDoc.latitude,
		longitude: baseDoc.longitude
	});

	let workingConfig = normalizeConfig(baseDoc.config, baseDoc.batteryKwh);
	let lastIngest: TelemetryIngestResponse | null = null;
	let lastSample: NormalizedTelemetrySample | null = null;

	for (let i = 0; i < stepsToRun; i++) {
		const isFinalStep = i === stepsToRun - 1;
		const stepBucketTime = new Date(startBucketMs + i * BUCKET_DURATION_MS);
		const sampleTimestamp = isFinalStep ? now : stepBucketTime;

		const step = stepBattery5Minutes(workingConfig, weather, 5);
		workingConfig = step.nextConfig;
		const gridImportKw = step.summary.gridPowerKw < 0 ? Math.abs(step.summary.gridPowerKw) : 0;

		const sampleToIngest: NormalizedTelemetrySample = {
			siteId: resolvedSiteId,
			timestamp: sampleTimestamp,
			solarKw: step.summary.solarKw,
			consumptionTotalKw: step.summary.totalConsumptionKw,
			houseConsumptionKw: step.summary.houseConsumptionKw,
			evChargerKw: step.summary.wallboxKw,
			batteryKwh: step.nextKwh,
			batteryCapacityKwh: workingConfig.batteryCapacityKwh,
			batterySocPercent: workingConfig.batterySocPercent,
			batteryPowerKw: step.summary.batteryPowerKw,
			batteryMode: step.batteryMode,
			gridKw: step.summary.gridPowerKw,
			gridImportKw,
			autarkyPct: step.summary.autarkyPercent,
			pvKwp: workingConfig.pvKwp,
			baseLoadKw: workingConfig.baseLoadKw,
			location: weather.location,
			latitude: weather.latitude ?? baseDoc.latitude,
			longitude: weather.longitude ?? baseDoc.longitude,
			consumers: workingConfig.consumers,
			source: 'collector'
		};

		lastIngest = await ingestTelemetrySample(sampleToIngest, {
			skipDedup: true,
			skipLiveStateSync: true
		});
		lastSample = sampleToIngest;
	}

	const finalBatteryKwh = resolveBatteryStoredKwh(workingConfig);
	const updatedStateDoc: LiveStateDocument = {
		siteId: resolvedSiteId,
		config: workingConfig,
		batteryKwh: finalBatteryKwh,
		location: weather.location,
		latitude: weather.latitude ?? baseDoc.latitude,
		longitude: weather.longitude ?? baseDoc.longitude,
		lastBucketStart: currentBucketStart,
		lastTickAt: now,
		updatedAt: now,
		resetAt: baseDoc.resetAt
	};

	await stateCollection.updateOne(
		{ siteId: resolvedSiteId },
		{
			$set: {
				config: updatedStateDoc.config,
				batteryKwh: updatedStateDoc.batteryKwh,
				location: updatedStateDoc.location,
				latitude: updatedStateDoc.latitude,
				longitude: updatedStateDoc.longitude,
				lastBucketStart: updatedStateDoc.lastBucketStart,
				lastTickAt: updatedStateDoc.lastTickAt,
				updatedAt: updatedStateDoc.updatedAt
			}
		},
		{ upsert: true }
	);

	const emittedSample = lastSample!;
	const emittedIngest = lastIngest!;

	return {
		ok: true,
		skipped: false,
		siteId: resolvedSiteId,
		timestamp: emittedIngest.timestamp,
		bucketStart: emittedIngest.bucketStart,
		sampleCount: emittedIngest.sampleCount,
		state: toLiveStateDTO(updatedStateDoc),
		sample: {
			siteId: resolvedSiteId,
			timestamp: emittedIngest.timestamp,
			solarKw: round2(emittedSample.solarKw),
			consumptionTotalKw: round2(emittedSample.consumptionTotalKw),
			houseConsumptionKw:
				emittedSample.houseConsumptionKw !== undefined
					? round2(emittedSample.houseConsumptionKw)
					: undefined,
			evChargerKw:
				emittedSample.evChargerKw !== undefined ? round2(emittedSample.evChargerKw) : undefined,
			batteryKwh: round2(emittedSample.batteryKwh),
			batteryCapacityKwh: emittedSample.batteryCapacityKwh,
			batterySocPercent: emittedSample.batterySocPercent,
			batteryPowerKw: emittedSample.batteryPowerKw,
			batteryMode: emittedSample.batteryMode,
			gridKw: emittedSample.gridKw,
			gridImportKw: emittedSample.gridImportKw,
			autarkyPct: emittedSample.autarkyPct,
			pvKwp: emittedSample.pvKwp,
			baseLoadKw: emittedSample.baseLoadKw,
			location: emittedSample.location,
			source: 'collector'
		}
	};
}

/**
 * Setzt alle Verlaufsdaten (Raw + 5-Min-Buckets) für eine siteId zurück,
 * speichert die geänderte PV-Leistung bzw. Location im Live-Zustand und erfasst direkt den ersten neuen Snapshot.
 */
export async function resetTelemetryForSite(
	input: NormalizedTelemetryResetInput
): Promise<TelemetryResetResponse> {
	const db = await ensureTelemetryCollections();
	const rawCollection = await getRawCollection(db);
	const bucketsCollection = await getBucketsCollection(db);
	const stateCollection = await getLiveStateCollection(db);

	const [rawDeleteResult, bucketDeleteResult] = await Promise.all([
		rawCollection.deleteMany({ siteId: input.siteId }),
		bucketsCollection.deleteMany({ siteId: input.siteId })
	]);

	const now = new Date();
	const currentBucketStart = floorTo5MinuteUtc(now);
	const weather = await getCurrentWeather(
		{
			label: input.location,
			latitude: input.latitude,
			longitude: input.longitude
		},
		{ forceRefresh: true }
	);

	const normalizedConfig = normalizeConfig(input.config);
	const batteryKwh = resolveBatteryStoredKwh(normalizedConfig);
	const summary = calculateEnergyFlow(normalizedConfig, weather);
	const gridImportKw = summary.gridPowerKw < 0 ? Math.abs(summary.gridPowerKw) : 0;

	const newStateDoc: LiveStateDocument = {
		siteId: input.siteId,
		config: normalizedConfig,
		batteryKwh,
		location: weather.location,
		latitude: weather.latitude ?? input.latitude,
		longitude: weather.longitude ?? input.longitude,
		lastBucketStart: currentBucketStart,
		lastTickAt: now,
		updatedAt: now,
		resetAt: now
	};

	await stateCollection.replaceOne({ siteId: input.siteId }, newStateDoc, { upsert: true });

	const firstSample: NormalizedTelemetrySample = {
		siteId: input.siteId,
		timestamp: now,
		solarKw: summary.solarKw,
		consumptionTotalKw: summary.totalConsumptionKw,
		houseConsumptionKw: summary.houseConsumptionKw,
		evChargerKw: summary.wallboxKw,
		batteryKwh,
		batteryCapacityKwh: normalizedConfig.batteryCapacityKwh,
		batterySocPercent: normalizedConfig.batterySocPercent,
		batteryPowerKw: summary.batteryPowerKw,
		batteryMode: summary.batteryMode,
		gridKw: summary.gridPowerKw,
		gridImportKw,
		autarkyPct: summary.autarkyPercent,
		pvKwp: normalizedConfig.pvKwp,
		baseLoadKw: normalizedConfig.baseLoadKw,
		location: weather.location,
		latitude: newStateDoc.latitude,
		longitude: newStateDoc.longitude,
		consumers: normalizedConfig.consumers,
		source: 'ui-change'
	};

	await ingestTelemetrySample(firstSample, { skipDedup: true, skipLiveStateSync: true });

	return {
		ok: true,
		siteId: input.siteId,
		reason: input.reason,
		deletedSamples: rawDeleteResult.deletedCount ?? 0,
		deletedBuckets: bucketDeleteResult.deletedCount ?? 0,
		resetAt: now.toISOString(),
		state: toLiveStateDTO(newStateDoc),
		sample: {
			siteId: input.siteId,
			timestamp: now.toISOString(),
			solarKw: firstSample.solarKw,
			consumptionTotalKw: firstSample.consumptionTotalKw,
			houseConsumptionKw: firstSample.houseConsumptionKw,
			evChargerKw: firstSample.evChargerKw,
			batteryKwh: round2(firstSample.batteryKwh),
			batteryCapacityKwh: firstSample.batteryCapacityKwh,
			batterySocPercent: firstSample.batterySocPercent,
			batteryPowerKw: firstSample.batteryPowerKw,
			batteryMode: firstSample.batteryMode,
			gridKw: firstSample.gridKw,
			gridImportKw: firstSample.gridImportKw,
			autarkyPct: firstSample.autarkyPct,
			pvKwp: firstSample.pvKwp,
			baseLoadKw: firstSample.baseLoadKw,
			location: firstSample.location,
			source: 'ui-change'
		}
	};
}

export async function getLatestTelemetry(siteId?: string): Promise<TelemetryLatestResponse> {
	const resolvedSiteId = sanitizeSiteId(siteId, getDefaultSiteId());
	const nowIso = new Date().toISOString();

	if (!isDatabaseConfigured()) {
		return {
			configured: false,
			connected: false,
			siteId: resolvedSiteId,
			syncedAt: nowIso,
			sample: null,
			state: null,
			error: 'MONGODB_URI ist nicht konfiguriert.'
		};
	}

	const db = await ensureTelemetryCollections();
	const [rawCollection, stateCollection] = await Promise.all([
		getRawCollection(db),
		getLiveStateCollection(db)
	]);

	const [latestRaw, stateDoc] = await Promise.all([
		rawCollection.findOne({ siteId: resolvedSiteId }, { sort: { timestamp: -1 } }),
		stateCollection.findOne({ siteId: resolvedSiteId })
	]);

	const liveState = stateDoc ? toLiveStateDTO(stateDoc) : null;

	if (latestRaw) {
		return {
			configured: true,
			connected: true,
			siteId: resolvedSiteId,
			syncedAt: nowIso,
			sample: toSampleDTO(latestRaw),
			state: liveState
		};
	}

	const bucketsCollection = await getBucketsCollection(db);
	const latestBucket = await bucketsCollection.findOne(
		{ siteId: resolvedSiteId },
		{ sort: { bucketStart: -1 } }
	);

	if (latestBucket) {
		return {
			configured: true,
			connected: true,
			siteId: resolvedSiteId,
			syncedAt: nowIso,
			sample: {
				siteId: latestBucket.siteId,
				timestamp: (latestBucket.lastSampleAt ?? latestBucket.bucketStart).toISOString(),
				solarKw: round2(latestBucket.solarKwAvg),
				consumptionTotalKw: round2(latestBucket.consumptionTotalKwAvg),
				batteryKwh: round2(latestBucket.batteryKwhLast),
				batteryCapacityKwh:
					typeof latestBucket.batteryCapacityKwhLast === 'number'
						? round2(latestBucket.batteryCapacityKwhLast)
						: undefined,
				evChargerKw:
					typeof latestBucket.evChargerKwAvg === 'number'
						? round2(latestBucket.evChargerKwAvg)
						: undefined,
				gridKw:
					typeof latestBucket.gridKwAvg === 'number' ? round2(latestBucket.gridKwAvg) : undefined,
				source: 'collector'
			},
			state: liveState
		};
	}

	return {
		configured: true,
		connected: true,
		siteId: resolvedSiteId,
		syncedAt: nowIso,
		sample: null,
		state: liveState
	};
}

export async function getTelemetrySeries(
	siteId: string | undefined,
	range: TelemetryRange = '24h'
): Promise<TelemetrySeriesResponse> {
	const resolvedSiteId = sanitizeSiteId(siteId, getDefaultSiteId());
	const now = new Date();
	const from = floorTo5MinuteUtc(new Date(now.getTime() - TELEMETRY_RANGE_MS[range]));

	if (!isDatabaseConfigured()) {
		return {
			configured: false,
			connected: false,
			siteId: resolvedSiteId,
			range,
			interval: '5m',
			from: from.toISOString(),
			to: now.toISOString(),
			syncedAt: now.toISOString(),
			buckets: [],
			error: 'MONGODB_URI ist nicht konfiguriert.'
		};
	}

	const bucketsCollection = await getBucketsCollection();
	const docs = await bucketsCollection
		.find({
			siteId: resolvedSiteId,
			bucketStart: { $gte: from, $lte: now }
		})
		.sort({ bucketStart: 1 })
		.toArray();

	return {
		configured: true,
		connected: true,
		siteId: resolvedSiteId,
		range,
		interval: '5m',
		from: from.toISOString(),
		to: now.toISOString(),
		syncedAt: now.toISOString(),
		buckets: docs.map(toBucketDTO)
	};
}
