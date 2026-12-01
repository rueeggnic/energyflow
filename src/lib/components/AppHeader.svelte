<script lang="ts">
	import { page } from '$app/state';

	const navItems = [
		{ href: '/', label: 'Cockpit' },
		{ href: '/szenarien', label: 'Szenarien' },
		{ href: '/szenarien/neu', label: '+ Neues Szenario' }
	];

	function isActive(href: string): boolean {
		const pathname = page.url.pathname;
		if (href === '/') return pathname === '/';
		if (href === '/szenarien') return pathname === '/szenarien';
		return pathname.startsWith(href);
	}
</script>

<header class="border-b border-slate-200 bg-white">
	<div
		class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8"
	>
		<div class="flex items-center gap-4">
			<a href="/" class="flex items-center gap-3 text-slate-900 no-underline">
				<span class="text-xl font-bold tracking-tight text-slate-900">Entraik</span>
				<span class="h-5 w-px bg-slate-200" aria-hidden="true"></span>
				<span class="text-sm font-medium text-slate-500">Smart Home Energy</span>
			</a>
		</div>

		<nav aria-label="Hauptnavigation" class="flex items-center gap-1.5">
			{#each navItems as item (item.href)}
				<a
					href={item.href}
					class="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors {isActive(item.href)
						? 'bg-slate-900 text-white'
						: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}"
					aria-current={isActive(item.href) ? 'page' : undefined}
				>
					{item.label}
				</a>
			{/each}
		</nav>

		<div class="hidden items-center gap-4 md:flex">
			<span
				class="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"
			>
				<span class="h-2 w-2 rounded-full bg-emerald-500"></span>
				Simulationsmodus
			</span>
			<span class="text-sm text-slate-500">Demo-Anlage · Zürich</span>
		</div>
	</div>
</header>
