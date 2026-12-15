<script lang="ts">
	import { onMount } from 'svelte';
	import ConsumerToggleCard from '#lib/components/ConsumerToggleCard.svelte';
	import EnergyFlowDiagram from '#lib/components/EnergyFlowDiagram.svelte';
	import ScenarioSavePanel from '#lib/components/ScenarioSavePanel.svelte';
	import SystemSliders from '#lib/components/SystemSliders.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import { calculateEnergyFlow } from '#lib/energy/calculator.ts';
	import {
		CONFIG_LIMITS,
		CONSUMER_CATALOG,
		createDefaultConfig,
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
		return {
			pvKwp: base.pvKwp,
			batteryCapacityKwh: base.batteryCapacityKwh,
			batterySocPercent: base.batterySocPercent,
			baseLoadKw: base.baseLoadKw,
			evChargingKw: base.consumers.evCharging ? evChargingKw : 0,
			consumers: { ...base.consumers }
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

	let summary = $derived(calculateEnergyFlow(config, currentWeather));

	let liveTimeLabel = $derived.by(() => {
		const timestamp = currentWeather.fetchedAt ? new Date(currentWeather.fetchedAt) : new Date();
		const formatted = new Intl.DateTimeFormat('de-CH', {
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Europe/Zurich'
		}).format(timestamp);
		return `Heute, ${formatted} Uhr`;
	});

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

	async function handleLocationSelect(next: LocationSelection): Promise<boolean> {
		const ok = await fetchWeatherForLocation(next, true);
		if (ok) {
			saveStoredLocation(selectedLocation);
		}
		return ok;
	}

	onMount(() => {
		if (initialScenario) return;
		const stored = loadStoredLocation();
		if (!stored) return;

		const isSameCoords =
			Math.abs(stored.latitude - selectedLocation.latitude) < 0.001 &&
			Math.abs(stored.longitude - selectedLocation.longitude) < 0.001 &&
			stored.label === selectedLocation.label;

		if (!isSameCoords) {
			void fetchWeatherForLocation(stored, false);
		}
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
		config.consumers[key] = !config.consumers[key];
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

	function handleReset() {
		config = createDefaultConfig();
		lastNonZeroEvKw = CONFIG_LIMITS.evChargingKw.max;
		if (mode === 'cockpit') {
			location = currentWeather.location;
		}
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
			? 'Passe Anlagenparameter und Verbraucher live an und speichere die Aktualisierung in MongoDB.'
			: mode === 'create'
				? 'Konfiguriere deine Anlage, prüfe den Energiefluss live und speichere das Szenario.'
				: 'Deine Energie. Dein Zuhause. Entdecke, was in deiner Anlage steckt.'
	);
</script>

<div class="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
	<!-- Kopfbereich -->
	<div class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{pageTitle}</h1>
			<p class="mt-1 text-sm text-slate-500">{pageSubtitle}</p>
		</div>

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
		<aside class="space-y-4 lg:col-span-4 xl:col-span-3">
			<h2 class="text-sm font-bold text-slate-800">Anlage &amp; Wetter</h2>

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
		</aside>

		<!-- Rechte Spalte: Energiefluss, Verbraucher & Speichern -->
		<div class="space-y-6 lg:col-span-8 xl:col-span-9">
			<div>
				<h2 class="mb-4 text-sm font-bold text-slate-800">Interaktives Energie-Cockpit</h2>
				<EnergyFlowDiagram {config} {summary} />
			</div>

			<div>
				<div class="mb-3 flex items-center justify-between gap-2">
					<h2 class="text-sm font-bold text-slate-800">Verbraucher interaktiv steuern</h2>
					<span class="text-xs text-slate-400">Klicken zum Umschalten</span>
				</div>

				<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
					{#each CONSUMER_CATALOG as consumer (consumer.key)}
						<ConsumerToggleCard
							{consumer}
							active={config.consumers[consumer.key]}
							onToggle={() => toggleConsumer(consumer.key)}
							sliderValue={consumer.isWallbox ? config.evChargingKw : undefined}
							sliderMin={consumer.isWallbox ? CONFIG_LIMITS.evChargingKw.min : undefined}
							sliderMax={consumer.isWallbox ? CONFIG_LIMITS.evChargingKw.max : undefined}
							sliderStep={consumer.isWallbox ? CONFIG_LIMITS.evChargingKw.step : undefined}
							onSliderChange={consumer.isWallbox ? handleEvChargingKwChange : undefined}
						/>
					{/each}
				</div>
			</div>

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
		</div>
	</div>
</div>
