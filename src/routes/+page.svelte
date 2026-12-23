<script lang="ts">
	import FeedbackBanner from '#lib/components/FeedbackBanner.svelte';
	import ScenarioWorkspace from '#lib/components/ScenarioWorkspace.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Smart Energy Cockpit – Entraik</title>
</svelte:head>

{#if data.loadError}
	<div class="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
		<FeedbackBanner variant="warning" title="Hinweis beim Laden" message={data.loadError} />
	</div>
{/if}

{#if !data.dbConfigured}
	<div class="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
		<FeedbackBanner
			variant="info"
			title="MongoDB noch nicht konfiguriert"
			message="Die Live-Simulation funktioniert sofort. Zum Speichern von Szenarien lege bitte lokal eine .env anhand von .env.example mit deiner MONGODB_URI an."
		/>
	</div>
{/if}

{#key data.scenario?.id ?? 'demo'}
	<ScenarioWorkspace
		mode="cockpit"
		action="?/save"
		initialScenario={data.scenario}
		initialLiveState={data.liveState}
		weather={data.weather}
		feedback={form}
		dbConfigured={data.dbConfigured}
		telemetrySiteId={data.telemetrySiteId}
	/>
{/key}
