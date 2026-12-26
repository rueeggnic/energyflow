<script lang="ts">
	import { enhance } from '$app/forms';
	import FeedbackBanner from '#lib/components/FeedbackBanner.svelte';
	import ToastNotification from '#lib/components/ToastNotification.svelte';
	import { getConfigurationWarnings, validateScenarioInput } from '#lib/energy/validation.ts';
	import {
		SCENARIO_STATUS_LABELS,
		type EnergyFlowSummary,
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
		summary: EnergyFlowSummary;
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
		summary,
		feedback = null,
		onReset
	}: Props = $props();

	let submitting = $state(false);
	let touched = $state<Record<string, boolean>>({});
	let attemptedSubmit = $state(false);
	let clientFormMessage = $state<string | null>(null);

	let clientValidation = $derived(
		validateScenarioInput({
			name,
			location,
			description,
			status,
			config
		})
	);

	let warnings = $derived(getConfigurationWarnings(config, summary));

	function fieldError(field: string): string | undefined {
		if (attemptedSubmit || touched[field]) {
			return clientValidation.errors[field] ?? feedback?.errors?.[field];
		}
		return feedback?.errors?.[field];
	}

	let heading = $derived(
		mode === 'edit'
			? 'Änderungen in MongoDB übernehmen'
			: mode === 'create'
				? 'Konfiguration validieren & in MongoDB speichern'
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

<div class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div>
			<h3 class="text-[15px] font-semibold tracking-tight text-slate-800">{heading}</h3>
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

	{#if warnings.length > 0}
		<div class="mt-4 space-y-2">
			{#each warnings as warning (warning.code)}
				<FeedbackBanner variant="warning" message={warning.message} />
			{/each}
		</div>
	{/if}

	{#if clientFormMessage}
		<div class="mt-4">
			<FeedbackBanner variant="error" message={clientFormMessage} dismissible />
		</div>
	{:else if feedback?.message}
		<div class="mt-4">
			<FeedbackBanner
				variant={feedback.success ? 'success' : 'error'}
				message={feedback.message}
				dismissible
				actionHref={feedback.success ? '/szenarien' : undefined}
				actionLabel={feedback.success ? 'In der Szenarien-Übersicht anzeigen' : undefined}
			/>
		</div>
	{/if}

	<form
		method="POST"
		{action}
		novalidate
		use:enhance={({ cancel }) => {
			attemptedSubmit = true;
			if (!clientValidation.valid) {
				clientFormMessage = 'Bitte korrigiere die markierten Felder vor dem Speichern.';
				cancel();
				return;
			}

			clientFormMessage = null;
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
		<input type="hidden" name="evChargingKw" value={config.evChargingKw} />
		<input type="hidden" name="evChargingStartHour" value={config.evChargingStartHour} />
		<input type="hidden" name="evChargingEndHour" value={config.evChargingEndHour} />
		<input type="hidden" name="consumer_light" value={String(config.consumers.light)} />
		<input type="hidden" name="consumer_cooking" value={String(config.consumers.cooking)} />
		<input type="hidden" name="consumer_cookingLunch" value={String(config.consumers.cookingLunch)} />
		<input
			type="hidden"
			name="consumer_cookingDinner"
			value={String(config.consumers.cookingDinner)}
		/>
		<input
			type="hidden"
			name="consumer_washingMachine"
			value={String(config.consumers.washingMachine)}
		/>
		<input type="hidden" name="consumer_evCharging" value={String(config.consumers.evCharging)} />

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			<div class="sm:col-span-2">
				<div class="flex items-center justify-between">
					<label for="scenario-name" class="block text-xs font-semibold text-slate-700">
						Szenario-Name *
					</label>
					<span class="text-[11px] {name.trim().length > 80 ? 'text-rose-600' : 'text-slate-400'}">
						{name.trim().length} / 80
					</span>
				</div>
				<input
					id="scenario-name"
					name="name"
					type="text"
					maxlength="80"
					placeholder="z. B. Zürich Nachmittag mit E-Auto"
					bind:value={name}
					onblur={() => (touched.name = true)}
					aria-invalid={Boolean(fieldError('name'))}
					aria-describedby={fieldError('name') ? 'scenario-name-error' : undefined}
					class="mt-1 w-full rounded-xl border px-3.5 py-2 text-sm text-slate-900 focus:ring-2 focus:outline-none {fieldError(
						'name'
					)
						? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
						: 'border-slate-300 focus:border-emerald-500 focus:ring-emerald-200'}"
				/>
				{#if fieldError('name')}
					<p id="scenario-name-error" class="mt-1 text-xs font-medium text-rose-600">
						{fieldError('name')}
					</p>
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
					Standort *
				</label>
				<input
					id="scenario-location"
					name="location"
					type="text"
					maxlength="80"
					bind:value={location}
					onblur={() => (touched.location = true)}
					aria-invalid={Boolean(fieldError('location'))}
					aria-describedby={fieldError('location') ? 'scenario-location-error' : undefined}
					class="mt-1 w-full rounded-xl border px-3.5 py-2 text-sm text-slate-900 focus:ring-2 focus:outline-none {fieldError(
						'location'
					)
						? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
						: 'border-slate-300 focus:border-emerald-500 focus:ring-emerald-200'}"
				/>
				{#if fieldError('location')}
					<p id="scenario-location-error" class="mt-1 text-xs font-medium text-rose-600">
						{fieldError('location')}
					</p>
				{/if}
			</div>

			<div class="sm:col-span-2">
				<div class="flex items-center justify-between">
					<label for="scenario-description" class="block text-xs font-semibold text-slate-700">
						Notiz (optional)
					</label>
					<span
						class="text-[11px] {description.trim().length > 300 ? 'text-rose-600' : 'text-slate-400'}"
					>
						{description.trim().length} / 300
					</span>
				</div>
				<input
					id="scenario-description"
					name="description"
					type="text"
					maxlength="300"
					placeholder="Kurze Bemerkung zur Anlagenkonfiguration…"
					bind:value={description}
					onblur={() => (touched.description = true)}
					aria-invalid={Boolean(fieldError('description'))}
					aria-describedby={fieldError('description') ? 'scenario-description-error' : undefined}
					class="mt-1 w-full rounded-xl border px-3.5 py-2 text-sm text-slate-900 focus:ring-2 focus:outline-none {fieldError(
						'description'
					)
						? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
						: 'border-slate-300 focus:border-emerald-500 focus:ring-emerald-200'}"
				/>
				{#if fieldError('description')}
					<p id="scenario-description-error" class="mt-1 text-xs font-medium text-rose-600">
						{fieldError('description')}
					</p>
				{/if}
			</div>
		</div>

		<div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
			<a
				href="/szenarien"
				class="text-xs font-medium text-slate-600 underline hover:text-slate-900"
			>
				Zur Szenarien-Übersicht
			</a>

			<button
				type="submit"
				disabled={submitting}
				class="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
			>
				{#if submitting}
					<svg
						class="h-4 w-4 animate-spin"
						viewBox="0 0 24 24"
						fill="none"
						aria-hidden="true"
					>
						<circle
							class="opacity-25"
							cx="12"
							cy="12"
							r="10"
							stroke="currentColor"
							stroke-width="3"
						/>
						<path
							class="opacity-75"
							fill="currentColor"
							d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4Z"
						/>
					</svg>
				{/if}
				{submitLabel}
			</button>
		</div>
	</form>
</div>

{#if feedback?.message}
	{#key feedback.message + (feedback.scenarioId ?? '')}
		<ToastNotification
			variant={feedback.success ? 'success' : 'error'}
			message={feedback.message}
			actionHref={feedback.success ? '/szenarien' : undefined}
			actionLabel={feedback.success ? 'Übersicht öffnen' : undefined}
		/>
	{/key}
{/if}
