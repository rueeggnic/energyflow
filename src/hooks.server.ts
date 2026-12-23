import type { ServerInit } from '@sveltejs/kit/hooks';
import { ensureTelemetryCollectorStarted } from '#lib/server/telemetryCollector.ts';

export const init: ServerInit = () => {
	ensureTelemetryCollectorStarted();
};
