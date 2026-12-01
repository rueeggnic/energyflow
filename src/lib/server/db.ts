import { MongoClient, type Db } from 'mongodb';
import { MONGODB_DB_NAME, MONGODB_URI } from '$app/env/private';

declare global {
	var __entraikMongoClientPromise: Promise<MongoClient> | undefined;
}

export class DatabaseConfigurationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'DatabaseConfigurationError';
	}
}

export function isDatabaseConfigured(): boolean {
	return Boolean(MONGODB_URI);
}

export function getDatabaseName(): string {
	return MONGODB_DB_NAME;
}

function getMongoClientPromise(): Promise<MongoClient> {
	if (!MONGODB_URI) {
		throw new DatabaseConfigurationError(
			'MONGODB_URI ist nicht konfiguriert. Bitte .env anhand von .env.example anlegen.'
		);
	}

	if (!globalThis.__entraikMongoClientPromise) {
		const client = new MongoClient(MONGODB_URI, {
			maxPoolSize: 10,
			serverSelectionTimeoutMS: 5000
		});

		globalThis.__entraikMongoClientPromise = client.connect().catch((err) => {
			globalThis.__entraikMongoClientPromise = undefined;
			throw err;
		});
	}

	return globalThis.__entraikMongoClientPromise;
}

export async function getDb(): Promise<Db> {
	const client = await getMongoClientPromise();
	return client.db(getDatabaseName());
}

export async function pingDatabase(): Promise<{
	configured: boolean;
	connected: boolean;
	dbName: string;
	message: string;
}> {
	const dbName = getDatabaseName();

	if (!isDatabaseConfigured()) {
		return {
			configured: false,
			connected: false,
			dbName,
			message: 'MONGODB_URI ist noch nicht gesetzt (.env fehlt).'
		};
	}

	try {
		const db = await getDb();
		await db.command({ ping: 1 });
		return {
			configured: true,
			connected: true,
			dbName,
			message: 'Verbindung zu MongoDB erfolgreich.'
		};
	} catch (error) {
		const detail = error instanceof Error ? error.message : 'Unbekannter Verbindungsfehler';
		return {
			configured: true,
			connected: false,
			dbName,
			message: `MongoDB nicht erreichbar: ${detail}`
		};
	}
}
