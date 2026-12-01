<script lang="ts">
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

<div class="flex min-h-screen flex-col bg-slate-50 text-slate-900">
	<AppHeader />
	<main class="flex-1">
		{@render children()}
	</main>
</div>
