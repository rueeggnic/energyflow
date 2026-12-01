<script lang="ts">
	import { page } from '$app/state';

	let statusCode = $derived(page.status);
	let errorMessage = $derived(
		page.error?.message ||
			(statusCode === 404
				? 'Die angeforderte Seite oder das Szenario existiert nicht.'
				: 'Es ist ein unerwarteter Fehler aufgetreten.')
	);
</script>

<svelte:head>
	<title>Fehler {statusCode} – Entraik</title>
</svelte:head>

<div class="mx-auto max-w-2xl px-4 py-16 sm:px-6">
	<div class="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
		<span
			class="inline-flex items-center rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700"
		>
			Status {statusCode}
		</span>

		<h1 class="mt-4 text-2xl font-bold text-slate-900">
			{#if statusCode === 404}
				Szenario oder Seite nicht gefunden
			{:else if statusCode === 503}
				Datenbank aktuell nicht erreichbar
			{:else}
				Etwas ist schiefgelaufen
			{/if}
		</h1>

		<p class="mt-2 text-sm text-slate-600">{errorMessage}</p>

		<div class="mt-6 flex flex-wrap justify-center gap-3">
			<a
				href="/"
				class="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
			>
				Zum Smart Energy Cockpit
			</a>
			<a
				href="/szenarien"
				class="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
			>
				Zur Szenarien-Übersicht
			</a>
		</div>
	</div>
</div>
