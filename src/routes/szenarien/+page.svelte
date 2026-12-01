<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import FeedbackBanner from '#lib/components/FeedbackBanner.svelte';
	import ScenarioCard from '#lib/components/ScenarioCard.svelte';
	import ToastNotification from '#lib/components/ToastNotification.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let retrying = $state(false);

	let activeToastMessage = $derived(form?.message ?? data.bannerMessage ?? null);
	let activeToastVariant = $derived<'success' | 'error'>(
		form?.message ? (form.success ? 'success' : 'error') : 'success'
	);

	async function handleRetry() {
		retrying = true;
		try {
			await invalidateAll();
		} finally {
			retrying = false;
		}
	}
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

	<!-- Kompakte Statuszeile -->
	<div
		class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-xs"
	>
		<div class="flex flex-wrap items-center gap-3">
			<span class="inline-flex items-center gap-1.5 font-semibold">
				<span
					class="h-2 w-2 rounded-full {data.dbError
						? 'bg-rose-500'
						: 'bg-emerald-500'}"
				></span>
				{data.dbError ? 'MongoDB nicht verfügbar' : 'MongoDB verbunden'}
			</span>
			{#if !data.dbError}
				<span class="text-slate-300">|</span>
				<span>
					<strong>{data.scenarios.length}</strong>
					{data.scenarios.length === 1 ? ' Szenario gespeichert' : ' Szenarien gespeichert'}
				</span>
			{/if}
		</div>

		{#if data.dbError}
			<button
				type="button"
				onclick={handleRetry}
				disabled={retrying}
				class="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
			>
				{retrying ? 'Prüfe…' : 'Erneut versuchen'}
			</button>
		{:else}
			<a href="/api/health" class="font-medium text-slate-500 hover:text-slate-800 hover:underline">
				DB-Status prüfen
			</a>
		{/if}
	</div>

	<div class="mt-4 space-y-3">
		{#if form?.message}
			<FeedbackBanner
				variant={form.success ? 'success' : 'error'}
				message={form.message}
				dismissible
			/>
		{:else if data.bannerMessage}
			<FeedbackBanner variant="success" message={data.bannerMessage} dismissible />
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

{#if activeToastMessage}
	{#key activeToastMessage}
		<ToastNotification variant={activeToastVariant} message={activeToastMessage} />
	{/key}
{/if}
