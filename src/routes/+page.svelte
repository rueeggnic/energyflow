<svelte:head>
	<title>Entraik – Smart Energy Cockpit</title>
</svelte:head>

<main class="min-h-screen bg-slate-50 px-6 py-12 text-slate-900">
	<div class="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
		<div class="flex items-center justify-between gap-4">
			<div>
				<p class="text-sm font-semibold tracking-wide text-slate-500">
					Entraik | Smart Home Energy
				</p>
				<h1 class="mt-1 text-2xl font-bold text-slate-900">Smart Energy Cockpit</h1>
			</div>
			<span
				class="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700"
			>
				<span class="h-2 w-2 rounded-full bg-emerald-500"></span>
				Setup bereit (Schritt 1)
			</span>
		</div>

		<p class="mt-4 text-sm text-slate-600">
			Das SvelteKit-3-Grundgerüst mit Tailwind CSS und dem serverseitigen MongoDB-Helper ist
			eingerichtet. Im nächsten Schritt folgen Informationsarchitektur, Datenmodell und
			Komponentenplan.
		</p>

		<div class="mt-6 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
			Health-Check-Endpunkt:
			<a class="font-medium text-emerald-700 underline" href="/api/health">/api/health</a>
		</div>
	</div>
</main>
