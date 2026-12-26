<script lang="ts">
	import { onMount } from 'svelte';
	import ConsumerToggleCard from '#lib/components/ConsumerToggleCard.svelte';
	import EnergyFlowDiagram from '#lib/components/EnergyFlowDiagram.svelte';
	import ScenarioSavePanel from '#lib/components/ScenarioSavePanel.svelte';
	import SeasonalEnergyCharts from '#lib/components/SeasonalEnergyCharts.svelte';
	import SystemSliders from '#lib/components/SystemSliders.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import {
		CONSUMER_TIME_WINDOWS,
		extractLiveEnergyFlowFromSeason,
		getCurrentSeasonKey,
		simulateAllSeasons,
		type SeasonKey,
		type WeatherDayType
	} from '#lib/energy/seasonalSimulation.ts';
	import {
		CONFIG_LIMITS,
		CONSUMER_CATALOG,
		createDefaultConfig,
		DEFAULT_EV_CHARGING_WINDOW,
		DEFAULT_LOCATION,
		DEFAULT_WEATHER_PROFILE,
		type ConsumerKey,
		type EnergyScenario,
		type EnergySystemConfig,
		type LocationSelection,
		type ScenarioStatus,
		type WeatherProfile
	} from '#lib/energy/types.ts';

	const LOCATION_STORAGE_KEY = 'entraik_selected_location';

	interface ActionFeedback {
		success?: boolean;
		message?: string;
		scenarioId?: string;
		errors?: Record<string, string>;
	}

	interface Props {
		mode: 'cockpit' | 'create' | 'edit';
		action: string;
		initialScenario?: EnergyScenario | null;
		weather?: WeatherProfile;
		feedback?: ActionFeedback | null;
	}

	let {
		mode,
		action,
		initialScenario = null,
		weather = DEFAULT_WEATHER_PROFILE,
		feedback = null
	}: Props = $props();

	function cloneConfig(source?: EnergySystemConfig): EnergySystemConfig {
		const base = source ?? createDefaultConfig();
		const evChargingKw =
			typeof base.evChargingKw === 'number' && Number.isFinite(base.evChargingKw)
				? base.evChargingKw
				: base.consumers.evCharging
					? CONFIG_LIMITS.evChargingKw.max
					: 0;
		const evChargingStartHour =
			typeof base.evChargingStartHour === 'number' && Number.isFinite(base.evChargingStartHour)
				? Math.min(23, Math.max(0, Math.round(base.evChargingStartHour)))
				: DEFAULT_EV_CHARGING_WINDOW.startHour;
		const evChargingEndHour =
			typeof base.evChargingEndHour === 'number' && Number.isFinite(base.evChargingEndHour)
				? Math.min(24, Math.max(evChargingStartHour + 1, Math.round(base.evChargingEndHour)))
				: Math.max(evChargingStartHour + 1, DEFAULT_EV_CHARGING_WINDOW.endHour);

		const batteryStoredKwh =
			base.batteryCapacityKwh <= 0
				? 0
				: typeof base.batteryStoredKwh === 'number' && Number.isFinite(base.batteryStoredKwh)
					? Math.min(base.batteryCapacityKwh, Math.max(0, base.batteryStoredKwh))
					: Math.round(((base.batteryCapacityKwh * base.batterySocPercent) / 100) * 1000) / 1000;

		const hasSplitCooking =
			typeof base.consumers.cookingLunch === 'boolean' ||
			typeof base.consumers.cookingDinner === 'boolean';
		const cookingLunch = hasSplitCooking ? Boolean(base.consumers.cookingLunch) : false;
		const cookingDinner = hasSplitCooking
			? Boolean(base.consumers.cookingDinner)
			: Boolean(base.consumers.cooking);

		return {
			pvKwp: base.pvKwp,
			batteryCapacityKwh: base.batteryCapacityKwh,
			batterySocPercent: base.batterySocPercent,
			batteryStoredKwh,
			baseLoadKw: base.baseLoadKw,
			evChargingKw: base.consumers.evCharging ? evChargingKw : 0,
			evChargingStartHour,
			evChargingEndHour,
			consumers: {
				light: Boolean(base.consumers.light),
				cooking: cookingLunch || cookingDinner,
				cookingLunch,
				cookingDinner,
				washingMachine: Boolean(base.consumers.washingMachine),
				evCharging: Boolean(base.consumers.evCharging) && evChargingKw > 0
			}
		};
	}

	// svelte-ignore state_referenced_locally
	let config = $state<EnergySystemConfig>(cloneConfig(initialScenario?.config));
	// svelte-ignore state_referenced_locally
	let lastNonZeroEvKw = $state(
		config.evChargingKw > 0 ? config.evChargingKw : CONFIG_LIMITS.evChargingKw.max
	);
	// svelte-ignore state_referenced_locally
	let name = $state(initialScenario?.name ?? '');
	// svelte-ignore state_referenced_locally
	let location = $state(initialScenario?.location ?? weather.location);
	// svelte-ignore state_referenced_locally
	let description = $state(initialScenario?.description ?? '');
	// svelte-ignore state_referenced_locally
	let status = $state<ScenarioStatus>(initialScenario?.status ?? 'gespeichert');

	// svelte-ignore state_referenced_locally
	let currentWeather = $state<WeatherProfile>(weather);
	// svelte-ignore state_referenced_locally
	let selectedLocation = $state<LocationSelection>({
		label: initialScenario?.location ?? weather.location ?? DEFAULT_LOCATION.label,
		latitude: weather.latitude ?? DEFAULT_LOCATION.latitude,
		longitude: weather.longitude ?? DEFAULT_LOCATION.longitude
	});
	let refreshingWeather = $state(false);

	// Batterie-Energieinhalt konsistent halten, wenn der Kapazitäts-Slider geändert wird
	let previousBatteryCapacity: number | null = null;
	$effect(() => {
		const cap = config.batteryCapacityKwh;
		if (previousBatteryCapacity === null) {
			previousBatteryCapacity = cap;
			return;
		}
		if (cap === previousBatteryCapacity) return;
		const prevCap = previousBatteryCapacity;
		previousBatteryCapacity = cap;

		if (cap <= 0) {
			config.batteryStoredKwh = 0;
		} else if (prevCap <= 0) {
			config.batteryStoredKwh = Math.round(((cap * config.batterySocPercent) / 100) * 1000) / 1000;
		} else {
			const currentKwh = config.batteryStoredKwh ?? (cap * config.batterySocPercent) / 100;
			const clampedKwh = Math.min(cap, Math.max(0, currentKwh));
			config.batteryStoredKwh = Math.round(clampedKwh * 1000) / 1000;
			config.batterySocPercent = Math.min(100, Math.max(0, Math.round((clampedKwh / cap) * 100)));
		}
	});

	let selectedSeason = $state<SeasonKey>(getCurrentSeasonKey());
	let selectedWeatherDay = $state<WeatherDayType>('sunny');
	let liveNow = $state<Date>(new Date());

	let seasonalSimulations = $derived(
		simulateAllSeasons(config, selectedLocation.latitude, selectedWeatherDay)
	);
	let activeSeasonSimulation = $derived(
		seasonalSimulations.find((sim) => sim.season.key === selectedSeason) ?? seasonalSimulations[0]
	);
	let liveSnapshot = $derived(
		extractLiveEnergyFlowFromSeason(activeSeasonSimulation, config, liveNow)
	);
	let summary = $derived(liveSnapshot.summary);

	let liveTimeLabel = $derived(`Heute, ${liveSnapshot.clockLabel} Uhr`);

	function loadStoredLocation(): LocationSelection | null {
		try {
			const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
			if (!raw) return null;
			const parsed = JSON.parse(raw) as Partial<LocationSelection>;
			if (
				typeof parsed.label === 'string' &&
				parsed.label.trim().length > 0 &&
				typeof parsed.latitude === 'number' &&
				typeof parsed.longitude === 'number' &&
				Number.isFinite(parsed.latitude) &&
				Number.isFinite(parsed.longitude)
			) {
				return {
					label: parsed.label.trim(),
					latitude: parsed.latitude,
					longitude: parsed.longitude
				};
			}
		} catch {
			// Ignorieren, falls localStorage nicht verfügbar oder ungültig ist
		}
		return null;
	}

	function saveStoredLocation(target: LocationSelection) {
		try {
			window.localStorage.setItem(
				LOCATION_STORAGE_KEY,
				JSON.stringify({
					label: target.label,
					latitude: target.latitude,
					longitude: target.longitude
				})
			);
		} catch {
			// Ignorieren, falls localStorage blockiert ist
		}
	}

	async function fetchWeatherForLocation(
		target: LocationSelection,
		forceRefresh = false
	): Promise<boolean> {
		refreshingWeather = true;
		try {
			const query = new URLSearchParams({
				lat: String(target.latitude),
				lon: String(target.longitude),
				label: target.label
			});
			if (forceRefresh) {
				query.set('refresh', '1');
			}
			const res = await fetch(`/api/weather?${query.toString()}`);
			if (!res.ok) return false;

			const nextWeather = (await res.json()) as WeatherProfile;
			currentWeather = nextWeather;
			selectedLocation = {
				label: nextWeather.location,
				latitude: nextWeather.latitude ?? target.latitude,
				longitude: nextWeather.longitude ?? target.longitude
			};
			location = nextWeather.location;
			return true;
		} catch {
			return false;
		} finally {
			refreshingWeather = false;
		}
	}

	async function refreshWeather() {
		await fetchWeatherForLocation(selectedLocation, true);
	}

	function isSameLocation(a: LocationSelection, b: LocationSelection): boolean {
		return (
			Math.abs(a.latitude - b.latitude) < 0.001 &&
			Math.abs(a.longitude - b.longitude) < 0.001 &&
			a.label === b.label
		);
	}

	async function handleLocationSelect(next: LocationSelection): Promise<boolean> {
		const ok = await fetchWeatherForLocation(next, true);
		if (ok) {
			saveStoredLocation(selectedLocation);
		}
		return ok;
	}

	onMount(() => {
		if (!initialScenario) {
			const stored = loadStoredLocation();
			if (stored && !isSameLocation(stored, selectedLocation)) {
				void fetchWeatherForLocation(stored, false);
			}
		}

		// Live-Uhrzeit alle 30 Sekunden aktualisieren, damit das Cockpit stets den aktuellen 15-Min-Punkt zeigt
		const clockTimer = setInterval(() => {
			if (document.visibilityState === 'visible') {
				liveNow = new Date();
			}
		}, 30_000);

		const onVisibilityChange = () => {
			if (document.visibilityState === 'visible') {
				liveNow = new Date();
			}
		};
		document.addEventListener('visibilitychange', onVisibilityChange);

		// Live-Wetter alle 5 Minuten aktualisieren
		const weatherTimer = setInterval(() => {
			if (document.visibilityState === 'visible') {
				void fetchWeatherForLocation(selectedLocation, false);
			}
		}, 5 * 60_000);

		return () => {
			clearInterval(clockTimer);
			clearInterval(weatherTimer);
			document.removeEventListener('visibilitychange', onVisibilityChange);
		};
	});

	function toggleConsumer(key: ConsumerKey) {
		if (key === 'evCharging') {
			if (config.consumers.evCharging && config.evChargingKw > 0) {
				lastNonZeroEvKw = config.evChargingKw;
				config.consumers.evCharging = false;
				config.evChargingKw = 0;
			} else {
				const nextKw = lastNonZeroEvKw > 0 ? lastNonZeroEvKw : CONFIG_LIMITS.evChargingKw.max;
				config.consumers.evCharging = true;
				config.evChargingKw = nextKw;
			}
			return;
		}
		if (key === 'cooking') {
			const nextState = !(config.consumers.cookingLunch || config.consumers.cookingDinner);
			config.consumers.cookingLunch = nextState;
			config.consumers.cookingDinner = nextState;
			config.consumers.cooking = nextState;
			return;
		}
		config.consumers[key] = !config.consumers[key];
	}

	function toggleCookingLunch() {
		config.consumers.cookingLunch = !config.consumers.cookingLunch;
		config.consumers.cooking = config.consumers.cookingLunch || config.consumers.cookingDinner;
	}

	function toggleCookingDinner() {
		config.consumers.cookingDinner = !config.consumers.cookingDinner;
		config.consumers.cooking = config.consumers.cookingLunch || config.consumers.cookingDinner;
	}

	function handleEvChargingKwChange(nextKw: number) {
		const clamped = Math.min(
			CONFIG_LIMITS.evChargingKw.max,
			Math.max(CONFIG_LIMITS.evChargingKw.min, Math.round(nextKw))
		);
		config.evChargingKw = clamped;
		config.consumers.evCharging = clamped > 0;
		if (clamped > 0) {
			lastNonZeroEvKw = clamped;
		}
	}

	function handleEvWindowChange(startHour: number, endHour: number) {
		const clampedStart = Math.min(23, Math.max(0, Math.round(startHour)));
		const clampedEnd = Math.min(24, Math.max(clampedStart + 1, Math.round(endHour)));
		config.evChargingStartHour = clampedStart;
		config.evChargingEndHour = clampedEnd;
	}

	function handleReset() {
		config = createDefaultConfig();
		lastNonZeroEvKw = CONFIG_LIMITS.evChargingKw.max;
	}

	function getScheduleHint(key: ConsumerKey): string | undefined {
		if (key === 'light') return 'Dunkelstunden (saisonal)';
		if (key === 'washingMachine') return `${CONSUMER_TIME_WINDOWS.washingMachine.label} Uhr`;
		return undefined;
	}

	let pageTitle = $derived(
		mode === 'edit'
			? `Szenario bearbeiten: ${initialScenario?.name ?? ''}`
			: mode === 'create'
				? 'Neues Anlagen-Szenario erfassen'
				: 'Smart Energy Cockpit'
	);

	let pageSubtitle = $derived(
		mode === 'edit'
			? 'Passe Anlagenparameter und Tages-Verbraucher live an und speichere die Aktualisierung in MongoDB.'
			: mode === 'create'
				? 'Konfiguriere deine Anlage, prüfe den Energiefluss & 24h-Saisonvergleich und speichere das Szenario.'
				: 'Deine Energie. Dein Zuhause. Entdecke, was in deiner Anlage steckt.'
	);
	let saveSectionHeading = $derived(
		mode === 'edit'
			? 'Szenario aktualisieren'
			: mode === 'create'
				? 'Neues Szenario speichern'
				: 'Szenario speichern'
	);
</script>

<div class="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
	<!-- Kopfbereich -->
	<div class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{pageTitle}</h1>
			<p class="mt-1 text-sm text-slate-500">{pageSubtitle}</p>
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<div
				class="inline-flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs shadow-xs"
			>
				<span class="inline-flex items-center gap-1.5 font-bold text-emerald-600">
					<span class="h-2 w-2 rounded-full bg-emerald-500"></span>
					LIVE
				</span>
				<span class="text-slate-500">{liveTimeLabel}</span>
			</div>
		</div>
	</div>

	{#if mode === 'cockpit' && initialScenario}
		<div
			class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900"
		>
			<span>
				Geladenes Szenario aus MongoDB: <strong>{initialScenario.name}</strong> ({initialScenario.location})
			</span>
			<div class="flex items-center gap-3">
				<a
					href="/szenarien/{initialScenario.id}/bearbeiten"
					class="font-semibold underline hover:text-blue-700"
				>
					Bearbeiten
				</a>
				<a href="/" class="font-medium text-blue-700 underline hover:text-blue-900">
					Demo-Ansicht
				</a>
			</div>
		</div>
	{/if}

	<!-- Zweispaltiges Cockpit -->
	<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
		<!-- Linke Spalte: Anlage & Wetter -->
		<aside class="lg:col-span-4 xl:col-span-3" aria-labelledby="system-weather-heading">
			<h2
				id="system-weather-heading"
				class="mb-3 text-lg font-bold tracking-tight text-slate-900"
			>
				Anlage &amp; Wetter
			</h2>

			<div class="space-y-4">
				<WeatherCard
					weather={currentWeather}
					{location}
					solarKw={summary.solarKw}
					refreshing={refreshingWeather}
					onRefresh={refreshWeather}
					onSelectLocation={handleLocationSelect}
				/>

				<SystemSliders
					bind:pvKwp={config.pvKwp}
					bind:batteryCapacityKwh={config.batteryCapacityKwh}
					bind:baseLoadKw={config.baseLoadKw}
				/>
			</div>
		</aside>

		<!-- Rechte Spalte: Energiefluss, Verbraucher, 24h-Saisonvergleich & Speichern -->
		<div class="space-y-8 lg:col-span-8 xl:col-span-9">
			<section aria-labelledby="cockpit-section-heading">
				<h2
					id="cockpit-section-heading"
					class="mb-3 text-lg font-bold tracking-tight text-slate-900"
				>
					Interaktives Energie-Cockpit
				</h2>
				<EnergyFlowDiagram
					{config}
					{summary}
					batterySocPercent={liveSnapshot.batterySocPercent}
					{selectedSeason}
					onSelectSeason={(next) => (selectedSeason = next)}
					{selectedWeatherDay}
					liveClockLabel={liveSnapshot.clockLabel}
				/>
			</section>

			<section aria-labelledby="consumers-section-heading">
				<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
					<h2
						id="consumers-section-heading"
						class="text-lg font-bold tracking-tight text-slate-900"
					>
						Verbraucher interaktiv steuern
					</h2>
					<span class="text-xs text-slate-500">Tagesprofil für alle 4 Jahreszeiten</span>
				</div>

				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
					{#each CONSUMER_CATALOG as consumer (consumer.key)}
						<ConsumerToggleCard
							{consumer}
							active={config.consumers[consumer.key]}
							onToggle={() => toggleConsumer(consumer.key)}
							scheduleHint={getScheduleHint(consumer.key)}
							cookingLunch={consumer.key === 'cooking' ? config.consumers.cookingLunch : undefined}
							cookingDinner={consumer.key === 'cooking' ? config.consumers.cookingDinner : undefined}
							onToggleCookingLunch={consumer.key === 'cooking' ? toggleCookingLunch : undefined}
							onToggleCookingDinner={consumer.key === 'cooking' ? toggleCookingDinner : undefined}
							sliderValue={consumer.isWallbox ? config.evChargingKw : undefined}
							sliderMin={consumer.isWallbox ? CONFIG_LIMITS.evChargingKw.min : undefined}
							sliderMax={consumer.isWallbox ? CONFIG_LIMITS.evChargingKw.max : undefined}
							sliderStep={consumer.isWallbox ? CONFIG_LIMITS.evChargingKw.step : undefined}
							onSliderChange={consumer.isWallbox ? handleEvChargingKwChange : undefined}
							evStartHour={consumer.isWallbox ? config.evChargingStartHour : undefined}
							evEndHour={consumer.isWallbox ? config.evChargingEndHour : undefined}
							onEvWindowChange={consumer.isWallbox ? handleEvWindowChange : undefined}
						/>
					{/each}
				</div>
			</section>

			<section aria-labelledby="seasonal-charts-heading">
				<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
					<h2
						id="seasonal-charts-heading"
						class="text-lg font-bold tracking-tight text-slate-900"
					>
						24-Stunden-Saisonvergleich
					</h2>
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700"
					>
						<span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
						On-Demand Simulation
					</span>
				</div>

				<SeasonalEnergyCharts
					{config}
					latitude={selectedLocation.latitude}
					location={selectedLocation.label}
					simulations={seasonalSimulations}
					{selectedSeason}
					onSelectSeason={(next) => (selectedSeason = next)}
					{selectedWeatherDay}
					onSelectWeatherDay={(next) => (selectedWeatherDay = next)}
					liveHour={liveSnapshot.liveHour}
				/>
			</section>

			<section aria-labelledby="scenario-save-heading">
				<h2
					id="scenario-save-heading"
					class="mb-3 text-lg font-bold tracking-tight text-slate-900"
				>
					{saveSectionHeading}
				</h2>

				<ScenarioSavePanel
					{mode}
					{action}
					scenarioId={mode === 'edit' ? initialScenario?.id : undefined}
					bind:name
					bind:location
					bind:description
					bind:status
					{config}
					{summary}
					{feedback}
					onReset={handleReset}
				/>
			</section>
		</div>
	</div>
</div>
