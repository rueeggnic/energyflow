import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	MONGODB_URI: {
		description: 'MongoDB-Verbindungszeichenfolge (z. B. MongoDB Atlas oder lokale Instanz)',
		schema: (value) => value?.trim() || undefined
	},
	MONGODB_DB_NAME: {
		description: 'Name der verwendeten MongoDB-Datenbank',
		schema: (value) => value?.trim() || 'entraik_energyflow'
	},
	TELEMETRY_DEFAULT_SITE_ID: {
		description: 'Standard-Site-ID für Live-Telemetrie und 5-Minuten-Aggregation',
		schema: (value) => value?.trim() || 'demo-zurich'
	},
	TELEMETRY_COLLECTOR_ENABLED: {
		description: 'Aktiviert den optionalen serverseitigen Fallback-Collector (true/false)',
		schema: (value) => {
			const normalized = value?.trim().toLowerCase();
			if (normalized === 'true' || normalized === '1') return true;
			if (normalized === 'false' || normalized === '0') return false;
			return undefined;
		}
	},
	TELEMETRY_CRON_SECRET: {
		description:
			'Optionales Bearer-Secret zum Absichern von POST /api/telemetry/tick (z. B. für Netlify Scheduled Functions oder externe Cron-Jobs)',
		schema: (value) => value?.trim() || undefined
	}
});
