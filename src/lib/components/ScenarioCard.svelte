<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatGridLabel } from '#lib/energy/calculator.ts';
	import { SCENARIO_STATUS_LABELS, type EnergyScenario } from '#lib/energy/types.ts';

	interface Props {
		scenario: EnergyScenario;
	}

	let { scenario }: Props = $props();
	let confirmingDelete = $state(false);
	let deleting = $state(false);

	let activeConsumerLabels = $derived.by(() => {
		const labels: string[] = [];
		if (scenario.config.consumers.light) {
			labels.push('Licht');
		}
		if (scenario.config.consumers.cookingLunch && scenario.config.consumers.cookingDinner) {
			labels.push('Kochen (Mittag & Abend)');
		} else if (scenario.config.consumers.cookingLunch) {
			labels.push('Kochen (Mittag)');
		} else if (scenario.config.consumers.cookingDinner || scenario.config.consumers.cooking) {
			labels.push('Kochen (Abend)');
		}
		if (scenario.config.consumers.washingMachine) {
			labels.push('Waschmaschine');
		}
		if (scenario.config.consumers.evCharging && scenario.config.evChargingKw > 0) {
			const start = String(scenario.config.evChargingStartHour).padStart(2, '0');
			const end = String(scenario.config.evChargingEndHour).padStart(2, '0');
			labels.push(`E-Auto (${scenario.config.evChargingKw} kW, ${start}–${end} Uhr)`);
		}
		return labels;
	});

	let formattedDate = $derived(
		new Intl.DateTimeFormat('de-CH', {
			dateStyle: 'medium',
			timeStyle: 'short'
		}).format(new Date(scenario.updatedAt))
	);

	let statusBadgeClass = $derived(
		scenario.status === 'abgeschlossen'
			? 'bg-emerald-50 text-emerald-700 border-emerald-200'
			: scenario.status === 'gespeichert'
				? 'bg-blue-50 text-blue-700 border-blue-200'
				: 'bg-amber-50 text-amber-700 border-amber-200'
	);

	let gridBadgeClass = $derived(
		scenario.summary.gridMode === 'feed_in'
			? 'bg-emerald-50 text-emerald-700'
			: scenario.summary.gridMode === 'grid_import'
				? 'bg-rose-50 text-rose-700'
				: 'bg-slate-100 text-slate-700'
	);
</script>

<article
	class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm"
>
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<div class="flex flex-wrap items-center gap-2">
				<h2 class="text-lg font-bold text-slate-900">{scenario.name}</h2>
				<span class="rounded-full border px-2.5 py-0.5 text-xs font-semibold {statusBadgeClass}">
					{SCENARIO_STATUS_LABELS[scenario.status]}
				</span>
			</div>
			<p class="mt-0.5 text-xs text-slate-500">
				{scenario.location} · Aktualisiert am {formattedDate}
			</p>
			{#if scenario.description}
				<p class="mt-2 text-sm text-slate-600">{scenario.description}</p>
			{/if}
		</div>

		<span class="rounded-lg px-3 py-1 text-xs font-semibold {gridBadgeClass}">
			{formatGridLabel(scenario.summary.gridMode)}: {Math.abs(scenario.summary.gridPowerKw).toFixed(
				1
			)} kW
		</span>
	</div>

	<dl class="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs sm:grid-cols-5">
		<div>
			<dt class="text-slate-500">PV-Anlage</dt>
			<dd class="mt-0.5 font-bold text-slate-900">
				{scenario.config.pvKwp} kWp ({scenario.summary.solarKw.toFixed(1)} kW)
			</dd>
		</div>
		<div>
			<dt class="text-slate-500">Speicher</dt>
			<dd class="mt-0.5 font-bold text-slate-900">{scenario.config.batteryCapacityKwh} kWh</dd>
		</div>
		<div>
			<dt class="text-slate-500">Gesamtverbrauch</dt>
			<dd class="mt-0.5 font-bold text-slate-900">
				{scenario.summary.totalConsumptionKw.toFixed(1)} kW
			</dd>
		</div>
		<div>
			<dt class="text-slate-500">Autarkie</dt>
			<dd class="mt-0.5 font-bold text-emerald-700">{scenario.summary.autarkyPercent}%</dd>
		</div>
		<div class="col-span-2 sm:col-span-1">
			<dt class="text-slate-500">Aktive Verbraucher</dt>
			<dd class="mt-0.5 font-medium text-slate-800">
				{activeConsumerLabels.length > 0 ? activeConsumerLabels.join(', ') : 'Keine (nur Grundlast)'}
			</dd>
		</div>
	</dl>

	<div class="mt-4 flex flex-wrap items-center justify-end gap-2">
		{#if confirmingDelete}
			<div
				class="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5"
			>
				<span class="text-xs font-medium text-rose-900">Wirklich aus MongoDB löschen?</span>
				<form
					method="POST"
					action="?/delete"
					use:enhance={() => {
						deleting = true;
						return async ({ update }) => {
							deleting = false;
							confirmingDelete = false;
							await update();
						};
					}}
				>
					<input type="hidden" name="id" value={scenario.id} />
					<button
						type="submit"
						disabled={deleting}
						class="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
					>
						{#if deleting}
							<svg class="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
						{deleting ? 'Lösche…' : 'Ja, löschen'}
					</button>
				</form>
				<button
					type="button"
					disabled={deleting}
					onclick={() => (confirmingDelete = false)}
					class="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
				>
					Abbrechen
				</button>
			</div>
		{:else}
			<a
				href="/?szenario={scenario.id}"
				class="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
			>
				Im Cockpit laden
			</a>
			<a
				href="/szenarien/{scenario.id}/bearbeiten"
				class="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
			>
				Bearbeiten
			</a>
			<button
				type="button"
				onclick={() => (confirmingDelete = true)}
				class="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100"
			>
				Löschen
			</button>
		{/if}
	</div>
</article>
