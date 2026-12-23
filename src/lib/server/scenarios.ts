import { ObjectId, type Collection, type WithId } from 'mongodb';
import { getDb } from '#lib/server/db.ts';
import { calculateEnergyFlow } from '#lib/energy/calculator.ts';
import {
	DEFAULT_EV_CHARGING_WINDOW,
	type EnergyFlowSummary,
	type EnergyScenario,
	type EnergySystemConfig,
	type ScenarioInput,
	type ScenarioStatus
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

	const rawStart =
		typeof doc.config.evChargingStartHour === 'number' &&
		Number.isFinite(doc.config.evChargingStartHour)
			? Math.min(23, Math.max(0, Math.round(doc.config.evChargingStartHour)))
			: DEFAULT_EV_CHARGING_WINDOW.startHour;
	const rawEnd =
		typeof doc.config.evChargingEndHour === 'number' &&
		Number.isFinite(doc.config.evChargingEndHour)
			? Math.min(24, Math.max(rawStart + 1, Math.round(doc.config.evChargingEndHour)))
			: Math.max(rawStart + 1, DEFAULT_EV_CHARGING_WINDOW.endHour);

	const rawConsumers = doc.config.consumers;
	const hasSplitCooking =
		typeof rawConsumers?.cookingLunch === 'boolean' ||
		typeof rawConsumers?.cookingDinner === 'boolean';
	const cookingLunch = hasSplitCooking ? Boolean(rawConsumers?.cookingLunch) : false;
	const cookingDinner = hasSplitCooking
		? Boolean(rawConsumers?.cookingDinner)
		: Boolean(rawConsumers?.cooking);

	return {
		id: doc._id.toHexString(),
		name: doc.name,
		location: doc.location,
		description: doc.description ?? '',
		status: doc.status,
		config: {
			...doc.config,
			evChargingKw,
			evChargingStartHour: rawStart,
			evChargingEndHour: rawEnd,
			consumers: {
				light: Boolean(rawConsumers?.light),
				cooking: cookingLunch || cookingDinner,
				cookingLunch,
				cookingDinner,
				washingMachine: Boolean(rawConsumers?.washingMachine),
				evCharging: Boolean(rawConsumers?.evCharging) && evChargingKw > 0
			}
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
