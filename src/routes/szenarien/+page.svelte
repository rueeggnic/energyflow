<script lang="ts">
	import FeedbackBanner from '#lib/components/FeedbackBanner.svelte';
	import ScenarioCard from '#lib/components/ScenarioCard.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Gespeicherte Szenarien – Entraik</title>
</svelte:head>

<div class="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
	<div class="flex flex-wrap items-center justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
				Gespeicherte Anlagen-Szenarien
			</h1>
			<p class="mt-1 text-sm text-slate-500">
				Alle in MongoDB gespeicherten Konfigurationen inkl. berechneter Netzbilanz und Autarkie.
			</p>
		</div>

		<a
			href="/szenarien/neu"
			class="inline-flex items-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
		>
			+ Neues Szenario erfassen
		</a>
	</div>

	<div class="mt-5 space-y-3">
		{#if form?.message}
			<FeedbackBanner variant={form.success ? 'success' : 'error'} message={form.message} />
		{:else if data.bannerMessage}
			<FeedbackBanner variant="success" message={data.bannerMessage} />
		{/if}

		{#if data.dbError}
			<FeedbackBanner
				variant={data.dbConfigured ? 'error' : 'warning'}
				title="Datenbank-Hinweis"
				message={data.dbError}
			/>
		{/if}
	</div>

	{#if !data.dbError && data.scenarios.length === 0}
		<div
			class="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"
		>
			<p class="text-base font-semibold text-slate-900">Noch keine Szenarien gespeichert</p>
			<p class="mt-1 text-sm text-slate-500">
				Simuliere deine erste Anlage im Cockpit und speichere sie in MongoDB.
			</p>
			<div class="mt-5 flex justify-center gap-3">
				<a
					href="/szenarien/neu"
					class="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
				>
					Erstes Szenario erstellen
				</a>
				<a
					href="/"
					class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
				>
					Zum Live-Cockpit
				</a>
			</div>
		</div>
	{:else if data.scenarios.length > 0}
		<div class="mt-6 space-y-4">
			{#each data.scenarios as scenario (scenario.id)}
				<ScenarioCard {scenario} />
			{/each}
		</div>
	{/if}
</div>
