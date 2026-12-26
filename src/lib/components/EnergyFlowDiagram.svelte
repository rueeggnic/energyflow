<script lang="ts">
	import { formatBatteryStatus, formatGridLabel } from '#lib/energy/calculator.ts';
	import {
		SEASONS,
		getWeatherDayDefinition,
		type SeasonKey,
		type WeatherDayType
	} from '#lib/energy/seasonalSimulation.ts';
	import type { EnergyFlowSummary, EnergySystemConfig } from '#lib/energy/types.ts';

	interface Props {
		config: EnergySystemConfig;
		summary: EnergyFlowSummary;
		batterySocPercent?: number;
		selectedSeason?: SeasonKey;
		onSelectSeason?: (season: SeasonKey) => void;
		selectedWeatherDay?: WeatherDayType;
		liveClockLabel?: string;
	}

	let {
		config,
		summary,
		batterySocPercent,
		selectedSeason,
		onSelectSeason,
		selectedWeatherDay,
		liveClockLabel
	}: Props = $props();

	let weatherDayLabel = $derived(
		selectedWeatherDay ? getWeatherDayDefinition(selectedWeatherDay).label : null
	);

	let displayedBatterySoc = $derived(
		typeof batterySocPercent === 'number' ? batterySocPercent : config.batterySocPercent
	);

	let batteryStatusText = $derived(
		summary.batteryMode === 'disabled'
			? 'Kein Speicher aktiv'
			: `${displayedBatterySoc}% · ${formatBatteryStatus(summary.batteryMode)}`
	);

	let gridStatusLabel = $derived(formatGridLabel(summary.gridMode));
	let wallboxActive = $derived(summary.wallboxKw > 0);
	let solarActive = $derived(summary.solarKw > 0);
	let batteryFlowActive = $derived(Math.abs(summary.batteryPowerKw) > 0);
	let gridFlowActive = $derived(Math.abs(summary.gridPowerKw) > 0);
</script>

<div class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h3 class="text-[15px] font-semibold tracking-tight text-slate-800">
				So fliesst deine Energie
			</h3>
			{#if liveClockLabel}
				<p class="mt-0.5 text-xs text-slate-500">
					Live-Stand aus dem Saison-Verlauf · {liveClockLabel} Uhr{#if weatherDayLabel}
						· {weatherDayLabel}{/if}
				</p>
			{/if}
		</div>

		{#if selectedSeason && onSelectSeason}
			<div
				class="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5"
				role="group"
				aria-label="Jahreszeit für Live-Cockpit wählen"
			>
				{#each SEASONS as season (season.key)}
					<button
						type="button"
						onclick={() => onSelectSeason(season.key)}
						aria-pressed={selectedSeason === season.key}
						class="rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors {selectedSeason ===
						season.key
							? 'bg-white text-slate-900 shadow-xs'
							: 'text-slate-500 hover:text-slate-800'}"
					>
						{season.label}
					</button>
				{/each}
			</div>
		{/if}
	</div>

	<div class="mt-4 rounded-2xl bg-[#f7f9fb] p-4 sm:p-6">
		<div class="mx-auto grid max-w-2xl grid-cols-1 items-center gap-4 md:grid-cols-3">
			<!-- Obere Reihe: Photovoltaik -->
			<div class="hidden md:block"></div>
			<div class="flex flex-col items-center">
				<div
					class="flex w-full max-w-52 items-center gap-3 rounded-xl border border-slate-200/70 bg-white px-4 py-3 shadow-xs"
				>
					<div
						class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-500"
						aria-hidden="true"
					>
						<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
							<rect x="3" y="5" width="18" height="12" rx="2" />
							<path d="M3 11h18M9 5v12M15 5v12M8 20h8" stroke-linecap="round" />
						</svg>
					</div>
					<div>
						<p class="text-[11px] font-medium text-slate-500">Photovoltaik</p>
						<p class="text-lg font-bold tracking-tight text-slate-900">
							{summary.solarKw.toFixed(1)} kW
						</p>
					</div>
				</div>

				<!-- Pfeil PV -> Haus -->
				<div class="my-1.5 flex flex-col items-center" aria-hidden="true">
					<svg
						class="h-9 w-5 {solarActive ? 'text-amber-500' : 'text-slate-300'}"
						viewBox="0 0 20 36"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
					>
						<line
							x1="10"
							y1="2"
							x2="10"
							y2="30"
							stroke-dasharray={solarActive ? undefined : '4 4'}
						/>
						<path d="M5 25l5 6 5-6" stroke-linecap="round" stroke-linejoin="round" />
					</svg>
				</div>
			</div>
			<div class="hidden md:block"></div>

			<!-- Mittlere Reihe: Batterie | Haus | Wallbox -->
			<div class="flex items-center justify-center gap-2 md:justify-end">
				<div
					class="w-full max-w-56 rounded-xl border border-slate-200/70 bg-white px-4 py-3 shadow-xs"
				>
					<div class="flex items-center gap-3">
						<div
							class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"
							aria-hidden="true"
						>
							<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
								<rect x="3" y="7" width="16" height="10" rx="2" />
								<path d="M21 10v4" stroke-linecap="round" />
								<rect x="6" y="10" width="7" height="4" rx="0.5" fill="currentColor" />
							</svg>
						</div>
						<div>
							<p class="text-[11px] font-medium text-slate-500">Batteriespeicher</p>
							<p class="text-base font-bold tracking-tight text-slate-900">
								{summary.batteryStoredKwh.toFixed(1)} / {config.batteryCapacityKwh} kWh
							</p>
						</div>
					</div>
					<p class="mt-2 text-[11px] font-medium text-slate-500">{batteryStatusText}</p>
				</div>

				<!-- Pfeil Haus <-> Batterie -->
				<div class="hidden shrink-0 flex-col items-center md:flex">
					<span
						class="text-[11px] font-semibold {batteryFlowActive
							? 'text-emerald-700'
							: 'text-slate-400'}"
					>
						{Math.abs(summary.batteryPowerKw).toFixed(1)} kW
					</span>
					<svg
						class="mt-0.5 h-5 w-12 {batteryFlowActive ? 'text-emerald-500' : 'text-slate-300'}"
						viewBox="0 0 48 20"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
					>
						{#if summary.batteryMode === 'charging'}
							<line x1="46" y1="10" x2="5" y2="10" />
							<path d="M11 5l-6 5 6 5" stroke-linecap="round" stroke-linejoin="round" />
						{:else if summary.batteryMode === 'discharging'}
							<line x1="2" y1="10" x2="43" y2="10" />
							<path d="M37 5l6 5-6 5" stroke-linecap="round" stroke-linejoin="round" />
						{:else}
							<line x1="4" y1="10" x2="44" y2="10" stroke-dasharray="4 4" />
						{/if}
					</svg>
				</div>
			</div>

			<!-- Zentrum: Haus-Illustration + Verbrauch -->
			<div class="flex flex-col items-center justify-center py-2">
				<svg
					class="h-24 w-28"
					viewBox="0 0 120 96"
					fill="none"
					aria-label="Smart Home Haus"
				>
					<path
						d="M16 46L60 12L104 46"
						stroke="#64748b"
						stroke-width="3"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
					<path
						d="M27 42V84H93V42"
						fill="#ffffff"
						stroke="#94a3b8"
						stroke-width="2.2"
						stroke-linejoin="round"
					/>
					<!-- PV-Module auf dem Dach -->
					<polygon points="60,17 42,32 60,46 78,32" fill="#1e3a5f" />
					<path d="M51 24.5L69 39.5M69 24.5L51 39.5" stroke="#93c5fd" stroke-width="1.2" />
					<!-- Fenster & Tür -->
					<rect x="35" y="54" width="14" height="14" rx="2" fill="#dcfce7" stroke="#86efac" />
					<rect x="71" y="54" width="14" height="14" rx="2" fill="#dcfce7" stroke="#86efac" />
					<rect x="54" y="62" width="12" height="22" rx="1.5" fill="#e2e8f0" stroke="#94a3b8" />
				</svg>

				<div
					class="-mt-2 inline-flex items-baseline gap-1.5 rounded-xl border border-slate-200/80 bg-white px-4 py-1.5 shadow-xs"
				>
					<span class="text-lg font-bold tracking-tight text-slate-900">
						{summary.houseConsumptionKw.toFixed(1)} kW
					</span>
					<span class="text-xs text-slate-500">Verbrauch</span>
				</div>
			</div>

			<!-- Rechts: Wallbox -->
			<div class="flex items-center justify-center gap-2 md:justify-start">
				<!-- Pfeil Haus -> Wallbox -->
				<div class="hidden shrink-0 flex-col items-center md:flex">
					<span
						class="text-[11px] font-semibold {wallboxActive ? 'text-blue-600' : 'text-slate-400'}"
					>
						{summary.wallboxKw.toFixed(1)} kW
					</span>
					<svg
						class="mt-0.5 h-5 w-12 {wallboxActive ? 'text-blue-500' : 'text-slate-300'}"
						viewBox="0 0 48 20"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
					>
						<line
							x1="2"
							y1="10"
							x2="43"
							y2="10"
							stroke-dasharray={wallboxActive ? undefined : '4 4'}
						/>
						<path d="M37 5l6 5-6 5" stroke-linecap="round" stroke-linejoin="round" />
					</svg>
				</div>

				<div
					class="w-full max-w-56 rounded-xl border border-slate-200/70 bg-white px-4 py-3 shadow-xs"
				>
					<div class="flex items-center gap-3">
						<div
							class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"
							aria-hidden="true"
						>
							<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
								<rect x="5" y="4" width="11" height="16" rx="2" />
								<path d="M16 9h2a1 1 0 0 1 1 1v5a2 2 0 0 1-2 2h-1" stroke-linecap="round" />
								<path d="M11 8l-2 4h3l-2 4" stroke-linecap="round" stroke-linejoin="round" />
							</svg>
						</div>
						<div>
							<p class="text-[11px] font-medium text-slate-500">E-Auto Ladestation</p>
							<p class="text-base font-bold tracking-tight text-slate-900">
								{wallboxActive ? `${summary.wallboxKw.toFixed(1)} kW` : 'Wallbox'}
							</p>
						</div>
					</div>
					<p
						class="mt-2 text-[11px] font-medium {wallboxActive
							? 'text-blue-600'
							: 'text-slate-500'}"
					>
						{wallboxActive ? 'Lädt aktiv · Fahrzeug verbunden' : 'Bereit · nicht verbunden'}
					</p>
				</div>
			</div>

			<!-- Untere Reihe: Stromnetz -->
			<div class="hidden md:block"></div>
			<div class="flex flex-col items-center">
				<div class="my-1.5 flex items-center gap-2" aria-hidden="true">
					<svg
						class="h-8 w-5 {summary.gridMode === 'feed_in'
							? 'text-emerald-500'
							: summary.gridMode === 'grid_import'
								? 'text-rose-500'
								: 'text-slate-300'}"
						viewBox="0 0 20 32"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
					>
						{#if summary.gridMode === 'feed_in'}
							<line x1="10" y1="2" x2="10" y2="27" />
							<path d="M5 22l5 6 5-6" stroke-linecap="round" stroke-linejoin="round" />
						{:else if summary.gridMode === 'grid_import'}
							<line x1="10" y1="30" x2="10" y2="5" />
							<path d="M5 10l5-6 5 6" stroke-linecap="round" stroke-linejoin="round" />
						{:else}
							<line x1="10" y1="4" x2="10" y2="28" stroke-dasharray="4 4" />
						{/if}
					</svg>
					<span
						class="text-xs font-semibold {gridFlowActive ? 'text-slate-700' : 'text-slate-400'}"
					>
						{Math.abs(summary.gridPowerKw).toFixed(1)} kW
					</span>
				</div>

				<div
					class="flex w-full max-w-52 items-center gap-3 rounded-xl border border-slate-200/70 bg-white px-4 py-3 shadow-xs"
				>
					<div
						class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"
						aria-hidden="true"
					>
						<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
							<path
								d="M12 3L7 21M12 3l5 18M6 10h12M7.5 15h9"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						</svg>
					</div>
					<div>
						<p class="text-[11px] font-medium text-slate-500">Stromnetz</p>
						<p
							class="text-base font-bold tracking-tight {summary.gridMode === 'feed_in'
								? 'text-emerald-700'
								: summary.gridMode === 'grid_import'
									? 'text-rose-700'
									: 'text-slate-900'}"
						>
							{gridStatusLabel}
						</p>
					</div>
				</div>
			</div>
			<div class="hidden md:block"></div>
		</div>
	</div>

	<div
		class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5 text-xs text-slate-500"
	>
		<div class="flex flex-wrap items-center gap-5">
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2 w-2 rounded-full bg-amber-500"></span>
				Solar
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2 w-2 rounded-full bg-emerald-500"></span>
				Batterie
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2 w-2 rounded-full bg-blue-500"></span>
				Verbrauch
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2 w-2 rounded-full bg-slate-500"></span>
				Netz
			</span>
		</div>
		<span>
			Inkl. {config.baseLoadKw.toFixed(1)} kW Grundlast
			{#if summary.consumersKw > 0}
				· Gesamt: {summary.totalConsumptionKw.toFixed(1)} kW
			{/if}
		</span>
	</div>
</div>
