/**
 * Netlify Scheduled Function:
 * Läuft alle 5 Minuten im Hintergrund auf Netlify (auch wenn kein Browser geöffnet ist)
 * und schreibt den aktuellen Live-Energiefluss inkl. Wetter- & Batterie-Fortschreibung nach MongoDB.
 */
export const config = {
	schedule: '*/5 * * * *'
};

export default async function handler(): Promise<void> {
	const baseUrl = (process.env.URL || process.env.DEPLOY_PRIME_URL || '').replace(/\/$/, '');
	if (!baseUrl) {
		console.warn('[netlify-telemetry-tick] Keine Site-URL (URL/DEPLOY_PRIME_URL) gesetzt.');
		return;
	}

	const headers: Record<string, string> = {
		'content-type': 'application/json'
	};
	if (process.env.TELEMETRY_CRON_SECRET) {
		headers.authorization = `Bearer ${process.env.TELEMETRY_CRON_SECRET}`;
	}

	const response = await fetch(`${baseUrl}/api/telemetry/tick`, {
		method: 'POST',
		headers
	});

	if (!response.ok) {
		const body = await response.text().catch(() => '');
		console.error(`[netlify-telemetry-tick] Tick fehlgeschlagen (${response.status}): ${body}`);
	}
}
