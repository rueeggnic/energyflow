<script lang="ts">
	import FeedbackBanner from '#lib/components/FeedbackBanner.svelte';
	import ScenarioWorkspace from '#lib/components/ScenarioWorkspace.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Neues Szenario erfassen – Entraik</title>
</svelte:head>

{#if !data.dbConfigured}
	<div class="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
		<FeedbackBanner
			variant="warning"
			title="MongoDB noch nicht konfiguriert"
			message="Für das Speichern neuer Szenarien wird eine gültige MONGODB_URI in der lokalen .env-Datei benötigt."
		/>
	</div>
{/if}

<ScenarioWorkspace mode="create" action="?/create" weather={data.weather} feedback={form} />
