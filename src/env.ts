import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	MONGODB_URI: {
		description: 'MongoDB-Verbindungszeichenfolge (z. B. MongoDB Atlas oder lokale Instanz)',
		schema: (value) => value?.trim() || undefined
	},
	MONGODB_DB_NAME: {
		description: 'Name der verwendeten MongoDB-Datenbank',
		schema: (value) => value?.trim() || 'entraik_energyflow'
	}
});
