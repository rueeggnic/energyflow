<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatGridLabel } from '#lib/energy/calculator.ts';
	import {
		CONSUMER_CATALOG,
		SCENARIO_STATUS_LABELS,
		type EnergyScenario
	} from '#lib/energy/types.ts';

	interface Props {
		scenario: EnergyScenario;
	}

	let { scenario }: Props = $props();
	let deleting = $state(false);

	let activeConsumerLabels = $derived(
		CONSUMER_CATALOG.filter((c) => scenario.config.consumers[c.key]).map((c) => c.label)
	);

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

<article class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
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
		<form
			method="POST"
			action="?/delete"
			use:enhance={({ cancel }) => {
				if (!confirm(`Szenario «${scenario.name}» wirklich aus MongoDB löschen?`)) {
					cancel();
					return;
				}
				deleting = true;
				return async ({ update }) => {
					deleting = false;
					await update();
				};
			}}
		>
			<input type="hidden" name="id" value={scenario.id} />
			<button
				type="submit"
				disabled={deleting}
				class="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
			>
				{deleting ? 'Lösche…' : 'Löschen'}
			</button>
		</form>
	</div>
</article>
