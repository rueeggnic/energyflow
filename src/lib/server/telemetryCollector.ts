import { TELEMETRY_COLLECTOR_ENABLED } from '$app/env/private';
import { msUntilNext5MinuteBoundary } from '#lib/energy/telemetry.ts';
import { isDatabaseConfigured } from '#lib/server/db.ts';
import { getDefaultSiteId, runTelemetryTick } from '#lib/server/telemetry.ts';

const STARTUP_CATCHUP_DELAY_MS = 3_000;
const BOUNDARY_BUFFER_MS = 1_500;

declare global {
	var __entraikTelemetryCollectorStarted: boolean | undefined;
	var __entraikTelemetryCollectorNextTimer: ReturnType<typeof setTimeout> | undefined;
	var __entraikTelemetryCollectorRunning: boolean | undefined;
	var __entraikTelemetryCollectorLastError: string | undefined;
}

function isServerlessRuntime(): boolean {
	return Boolean(
		process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL
	);
}

function shouldEnableCollector(): boolean {
	if (!isDatabaseConfigured()) return false;
	if (typeof TELEMETRY_COLLECTOR_ENABLED === 'boolean') {
		return TELEMETRY_COLLECTOR_ENABLED;
	}
	return !isServerlessRuntime();
}

async function execute5MinuteTick(): Promise<void> {
	if (globalThis.__entraikTelemetryCollectorRunning) return;
	globalThis.__entraikTelemetryCollectorRunning = true;

	try {
		await runTelemetryTick(getDefaultSiteId(), { force: false });
		globalThis.__entraikTelemetryCollectorLastError = undefined;
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Unbekannter Collector-Fehler';
		if (globalThis.__entraikTelemetryCollectorLastError !== message) {
			globalThis.__entraikTelemetryCollectorLastError = message;
			console.warn(`[telemetry-collector] 5-Minuten-Tick übersprungen: ${message}`);
		}
	} finally {
		globalThis.__entraikTelemetryCollectorRunning = false;
	}
}

function scheduleNext5MinuteTick(): void {
	const delayMs = msUntilNext5MinuteBoundary() + BOUNDARY_BUFFER_MS;
	const timer = setTimeout(() => {
		void execute5MinuteTick().finally(() => {
			scheduleNext5MinuteTick();
		});
	}, delayMs);

	if (typeof timer.unref === 'function') {
		timer.unref();
	}

	globalThis.__entraikTelemetryCollectorNextTimer = timer;
}

export function ensureTelemetryCollectorStarted(): void {
	if (globalThis.__entraikTelemetryCollectorStarted || !shouldEnableCollector()) {
		return;
	}
	globalThis.__entraikTelemetryCollectorStarted = true;

	// Catch-up beim Serverstart (falls bereits mindestens eine 5-Minuten-Grenze vergangen ist)
	const startupTimer = setTimeout(() => {
		void execute5MinuteTick();
	}, STARTUP_CATCHUP_DELAY_MS);
	if (typeof startupTimer.unref === 'function') {
		startupTimer.unref();
	}

	// Danach strikt synchron auf jede 5-Minuten-Grenze (:00, :05, :10, ...)
	scheduleNext5MinuteTick();
}
