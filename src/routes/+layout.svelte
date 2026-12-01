<script lang="ts">
	import { navigating } from '$app/state';
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Entraik – Smart Energy Cockpit</title>
</svelte:head>

<div class="relative flex min-h-screen flex-col bg-slate-50 text-slate-900">
	{#if navigating.to}
		<div
			role="status"
			aria-label="Seite wird geladen"
			class="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-emerald-100"
		>
			<div class="h-full w-1/2 animate-pulse bg-emerald-500"></div>
		</div>
	{/if}

	<AppHeader />
	<main class="flex-1">
		{@render children()}
	</main>
</div>
