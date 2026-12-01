<script lang="ts">
	import { enhance } from '$app/forms';
	import FeedbackBanner from '#lib/components/FeedbackBanner.svelte';
	import {
		SCENARIO_STATUS_LABELS,
		type EnergySystemConfig,
		type ScenarioStatus
	} from '#lib/energy/types.ts';

	interface ActionFeedback {
		success?: boolean;
		message?: string;
		scenarioId?: string;
		errors?: Record<string, string>;
	}

	interface Props {
		mode: 'cockpit' | 'create' | 'edit';
		action: string;
		scenarioId?: string;
		name: string;
		location: string;
		description: string;
		status: ScenarioStatus;
		config: EnergySystemConfig;
		feedback?: ActionFeedback | null;
		onReset?: () => void;
	}

	let {
		mode,
		action,
		scenarioId,
		name = $bindable(),
		location = $bindable(),
		description = $bindable(),
		status = $bindable(),
		config,
		feedback = null,
		onReset
	}: Props = $props();

	let submitting = $state(false);

	let heading = $derived(
		mode === 'edit'
			? 'Szenario aktualisieren'
			: mode === 'create'
				? 'Szenario validieren & in MongoDB speichern'
				: 'Aktuelle Simulation als Szenario speichern'
	);

	let submitLabel = $derived(
		submitting
			? 'Speichere…'
			: mode === 'edit'
				? 'Änderungen speichern'
				: 'In MongoDB speichern'
	);
</script>

<section class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div>
			<h3 class="text-base font-bold text-slate-900">{heading}</h3>
			<p class="mt-0.5 text-xs text-slate-500">
				Die eingestellten Schieberegler und Verbraucher werden zusammen mit der berechneten
				Netzbilanz in MongoDB persistiert.
			</p>
		</div>
		{#if onReset}
			<button
				type="button"
				onclick={onReset}
				class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
			>
				Auf Standardwerte zurücksetzen
			</button>
		{/if}
	</div>

	{#if feedback?.message}
		<div class="mt-4">
			<FeedbackBanner
				variant={feedback.success ? 'success' : 'error'}
				message={feedback.message}
			/>
		</div>
	{/if}

	<form
		method="POST"
		{action}
		use:enhance={() => {
			submitting = true;
			return async ({ update }) => {
				submitting = false;
				await update({ reset: false });
			};
		}}
		class="mt-4 space-y-4"
	>
		{#if scenarioId}
			<input type="hidden" name="scenarioId" value={scenarioId} />
		{/if}
		<input type="hidden" name="pvKwp" value={config.pvKwp} />
		<input type="hidden" name="batteryCapacityKwh" value={config.batteryCapacityKwh} />
		<input type="hidden" name="batterySocPercent" value={config.batterySocPercent} />
		<input type="hidden" name="baseLoadKw" value={config.baseLoadKw} />
		<input type="hidden" name="consumer_light" value={String(config.consumers.light)} />
		<input type="hidden" name="consumer_cooking" value={String(config.consumers.cooking)} />
		<input
			type="hidden"
			name="consumer_washingMachine"
			value={String(config.consumers.washingMachine)}
		/>
		<input type="hidden" name="consumer_evCharging" value={String(config.consumers.evCharging)} />

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			<div class="sm:col-span-2">
				<label for="scenario-name" class="block text-xs font-semibold text-slate-700">
					Szenario-Name *
				</label>
				<input
					id="scenario-name"
					name="name"
					type="text"
					required
					minlength="2"
					maxlength="80"
					placeholder="z. B. Zürich Nachmittag mit E-Auto"
					bind:value={name}
					class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
				/>
				{#if feedback?.errors?.name}
					<p class="mt-1 text-xs text-rose-600">{feedback.errors.name}</p>
				{/if}
			</div>

			<div>
				<label for="scenario-status" class="block text-xs font-semibold text-slate-700">
					Status
				</label>
				<select
					id="scenario-status"
					name="status"
					bind:value={status}
					class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
				>
					{#each Object.entries(SCENARIO_STATUS_LABELS) as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</select>
			</div>
		</div>

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			<div>
				<label for="scenario-location" class="block text-xs font-semibold text-slate-700">
					Standort
				</label>
				<input
					id="scenario-location"
					name="location"
					type="text"
					required
					maxlength="80"
					bind:value={location}
					class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
				/>
				{#if feedback?.errors?.location}
					<p class="mt-1 text-xs text-rose-600">{feedback.errors.location}</p>
				{/if}
			</div>

			<div class="sm:col-span-2">
				<label for="scenario-description" class="block text-xs font-semibold text-slate-700">
					Notiz (optional)
				</label>
				<input
					id="scenario-description"
					name="description"
					type="text"
					maxlength="300"
					placeholder="Kurze Bemerkung zur Anlagenkonfiguration…"
					bind:value={description}
					class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
				/>
				{#if feedback?.errors?.description}
					<p class="mt-1 text-xs text-rose-600">{feedback.errors.description}</p>
				{/if}
			</div>
		</div>

		<div class="flex flex-wrap items-center justify-between gap-3 pt-1">
			<a
				href="/szenarien"
				class="text-xs font-medium text-slate-600 underline hover:text-slate-900"
			>
				Zur Szenarien-Übersicht
			</a>

			<button
				type="submit"
				disabled={submitting}
				class="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
			>
				{submitLabel}
			</button>
		</div>
	</form>
</section>
