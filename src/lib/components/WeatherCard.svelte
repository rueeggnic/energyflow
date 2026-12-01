<script lang="ts">
	import { DEFAULT_WEATHER_PROFILE, type WeatherProfile } from '#lib/energy/types.ts';

	interface Props {
		weather?: WeatherProfile;
		location?: string;
		solarKw: number;
		refreshing?: boolean;
		onRefresh?: () => void;
	}

	let {
		weather = DEFAULT_WEATHER_PROFILE,
		location,
		solarKw,
		refreshing = false,
		onRefresh
	}: Props = $props();

	let displayLocation = $derived(location?.trim() || weather.location);
	let isLive = $derived(weather.source === 'live');
</script>

<section class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
	<div class="flex items-start justify-between gap-3">
		<div>
			<div class="flex items-center gap-2">
				<p class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
					Dein Standort
				</p>
				<span
					class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold {isLive
						? 'bg-emerald-50 text-emerald-700'
						: 'bg-slate-100 text-slate-500'}"
					title={isLive
						? 'Aktuelle Wetterdaten via Open-Meteo'
						: 'Standard-Wetterdaten (API-Fallback)'}
				>
					<span
						class="h-1.5 w-1.5 rounded-full {isLive ? 'bg-emerald-500' : 'bg-slate-400'}"
					></span>
					{isLive ? 'Live-Wetter' : 'Fallback'}
				</span>
			</div>
			<p class="mt-0.5 text-sm font-medium text-slate-700">{displayLocation}</p>
			<p class="mt-3 text-lg font-bold tracking-tight text-slate-900">
				{weather.conditionLabel} · {weather.temperatureC}°C
			</p>
			{#if typeof weather.cloudCoverPercent === 'number'}
				<p class="mt-0.5 text-[11px] text-slate-400">
					Bewölkung: {weather.cloudCoverPercent}%
					{#if onRefresh}
						·
						<button
							type="button"
							onclick={onRefresh}
							disabled={refreshing}
							class="font-medium text-slate-500 underline hover:text-slate-800 disabled:opacity-50"
						>
							{refreshing ? 'Lädt…' : 'Aktualisieren'}
						</button>
					{/if}
				</p>
			{/if}
		</div>

		<div
			class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-50 {weather.icon ===
			'sun'
				? 'text-amber-500'
				: weather.icon === 'partly-cloudy'
					? 'text-amber-500'
					: weather.icon === 'rain' || weather.icon === 'snow'
						? 'text-blue-500'
						: weather.icon === 'storm'
							? 'text-indigo-600'
							: 'text-slate-500'}"
			aria-hidden="true"
		>
			{#if weather.icon === 'sun'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
					<circle cx="12" cy="12" r="4" />
					<path
						stroke-linecap="round"
						d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77"
					/>
				</svg>
			{:else if weather.icon === 'partly-cloudy'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path stroke-linecap="round" d="M12 3v1.5M5.6 5.6l1.1 1.1M18.4 5.6l-1.1 1.1M4 11h1.5" />
					<path d="M9.5 11.5a3.5 3.5 0 0 1 6.2-2.2" />
					<path
						stroke="#64748b"
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M7 19h10.5a3.5 3.5 0 0 0 .7-6.93A4.75 4.75 0 0 0 8.8 11 3.75 3.75 0 0 0 7 19Z"
					/>
				</svg>
			{:else if weather.icon === 'rain'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path
						stroke="#64748b"
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 15h11a3.5 3.5 0 0 0 .7-6.93A5 5 0 0 0 8.2 7 3.75 3.75 0 0 0 6.5 15Z"
					/>
					<path stroke-linecap="round" d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5" />
				</svg>
			{:else if weather.icon === 'snow'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path
						stroke="#64748b"
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 15h11a3.5 3.5 0 0 0 .7-6.93A5 5 0 0 0 8.2 7 3.75 3.75 0 0 0 6.5 15Z"
					/>
					<circle cx="8.5" cy="19" r="1" fill="currentColor" />
					<circle cx="12.5" cy="20" r="1" fill="currentColor" />
					<circle cx="16.5" cy="19" r="1" fill="currentColor" />
				</svg>
			{:else if weather.icon === 'storm'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path
						stroke="#64748b"
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 15h11a3.5 3.5 0 0 0 .7-6.93A5 5 0 0 0 8.2 7 3.75 3.75 0 0 0 6.5 15Z"
					/>
					<path stroke-linecap="round" stroke-linejoin="round" d="M13 15l-2 3.5h2.5L11.5 22" />
				</svg>
			{:else if weather.icon === 'fog'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 14h11a3.5 3.5 0 0 0 .7-6.93A5 5 0 0 0 8.2 6 3.75 3.75 0 0 0 6.5 14Z"
					/>
					<path stroke-linecap="round" d="M5 17.5h14M7 20.5h10" />
				</svg>
			{:else}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 18h11a4 4 0 0 0 .8-7.92A5.5 5.5 0 0 0 7.6 8.5 4.25 4.25 0 0 0 6.5 18Z"
					/>
				</svg>
			{/if}
		</div>
	</div>

	<div class="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-sm">
		<span class="text-slate-500">Aktuelle Solarleistung:</span>
		<span class="font-bold text-emerald-700">{solarKw.toFixed(1)} kW</span>
	</div>
</section>
