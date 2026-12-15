import { ObjectId, type Collection, type WithId } from 'mongodb';
import { getDb } from '#lib/server/db.ts';
import { calculateEnergyFlow } from '#lib/energy/calculator.ts';
import type {
	EnergyFlowSummary,
	EnergyScenario,
	EnergySystemConfig,
	ScenarioInput,
	ScenarioStatus
} from '#lib/energy/types.ts';

const COLLECTION_NAME = 'scenarios';

interface ScenarioDocument {
	name: string;
	location: string;
	description: string;
	status: ScenarioStatus;
	config: EnergySystemConfig;
	summary: EnergyFlowSummary;
	createdAt: Date;
	updatedAt: Date;
}

async function getScenariosCollection(): Promise<Collection<ScenarioDocument>> {
	const db = await getDb();
	return db.collection<ScenarioDocument>(COLLECTION_NAME);
}

function toEnergyScenario(doc: WithId<ScenarioDocument>): EnergyScenario {
	const evChargingKw =
		typeof doc.config.evChargingKw === 'number' && Number.isFinite(doc.config.evChargingKw)
			? doc.config.evChargingKw
			: doc.config.consumers?.evCharging
				? 11
				: 0;

	return {
		id: doc._id.toHexString(),
		name: doc.name,
		location: doc.location,
		description: doc.description ?? '',
		status: doc.status,
		config: {
			...doc.config,
			evChargingKw
		},
		summary: doc.summary,
		createdAt: doc.createdAt.toISOString(),
		updatedAt: doc.updatedAt.toISOString()
	};
}

export async function listScenarios(): Promise<EnergyScenario[]> {
	const collection = await getScenariosCollection();
	const docs = await collection.find({}).sort({ updatedAt: -1 }).toArray();
	return docs.map(toEnergyScenario);
}

export async function getScenarioById(id: string): Promise<EnergyScenario | null> {
	if (!ObjectId.isValid(id)) {
		return null;
	}

	const collection = await getScenariosCollection();
	const doc = await collection.findOne({ _id: new ObjectId(id) });
	return doc ? toEnergyScenario(doc) : null;
}

export async function createScenario(input: ScenarioInput): Promise<EnergyScenario> {
	const collection = await getScenariosCollection();
	const now = new Date();
	const summary = calculateEnergyFlow(input.config);

	const document: ScenarioDocument = {
		name: input.name,
		location: input.location,
		description: input.description,
		status: input.status,
		config: input.config,
		summary,
		createdAt: now,
		updatedAt: now
	};

	const result = await collection.insertOne(document);
	return toEnergyScenario({
		_id: result.insertedId,
		...document
	});
}

export async function updateScenario(
	id: string,
	input: ScenarioInput
): Promise<EnergyScenario | null> {
	if (!ObjectId.isValid(id)) {
		return null;
	}

	const collection = await getScenariosCollection();
	const now = new Date();
	const summary = calculateEnergyFlow(input.config);

	const updated = await collection.findOneAndUpdate(
		{ _id: new ObjectId(id) },
		{
			$set: {
				name: input.name,
				location: input.location,
				description: input.description,
				status: input.status,
				config: input.config,
				summary,
				updatedAt: now
			}
		},
		{ returnDocument: 'after' }
	);

	return updated ? toEnergyScenario(updated) : null;
}

export async function deleteScenario(id: string): Promise<boolean> {
	if (!ObjectId.isValid(id)) {
		return false;
	}

	const collection = await getScenariosCollection();
	const result = await collection.deleteOne({ _id: new ObjectId(id) });
	return result.deletedCount === 1;
}
