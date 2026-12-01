<script lang="ts">
	import ScenarioWorkspace from '#lib/components/ScenarioWorkspace.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.scenario.name} bearbeiten – Entraik</title>
</svelte:head>

{#key data.scenario.id}
	<ScenarioWorkspace
		mode="edit"
		action="?/update"
		initialScenario={data.scenario}
		weather={data.weather}
		feedback={form}
	/>
{/key}
