<script lang="ts">
	import { onMount } from 'svelte';
	import ConfirmResetModal from '#lib/components/ConfirmResetModal.svelte';
	import ConsumerToggleCard from '#lib/components/ConsumerToggleCard.svelte';
	import EnergyFlowDiagram from '#lib/components/EnergyFlowDiagram.svelte';
	import EnergyHistoryChart, {
		type TelemetrySyncState
	} from '#lib/components/EnergyHistoryChart.svelte';
	import ScenarioSavePanel from '#lib/components/ScenarioSavePanel.svelte';
	import SystemSliders from '#lib/components/SystemSliders.svelte';
	import ToastNotification from '#lib/components/ToastNotification.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import { calculateEnergyFlow } from '#lib/energy/calculator.ts';
	import {
		DEFAULT_SITE_ID,
		formatZurichTime,
		msUntilNext5MinuteBoundary,
		type TelemetryIngestResponse,
		type TelemetryLatestResponse,
		type TelemetryLiveState,
		type TelemetryResetResponse,
		type TelemetrySampleDTO,
		type TelemetrySampleInput,
		type TelemetrySource
	} from '#lib/energy/telemetry.ts';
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
		initialLiveState?: TelemetryLiveState | null;
		weather?: WeatherProfile;
		feedback?: ActionFeedback | null;
		dbConfigured?: boolean;
		telemetrySiteId?: string;
	}

	let {
		mode,
		action,
		initialScenario = null,
		initialLiveState = null,
		weather = DEFAULT_WEATHER_PROFILE,
		feedback = null,
		dbConfigured = true,
		telemetrySiteId = DEFAULT_SITE_ID
	}: Props = $props();

	function cloneConfig(source?: EnergySystemConfig): EnergySystemConfig {
		const base = source ?? createDefaultConfig();
		const evChargingKw =
			typeof base.evChargingKw === 'number' && Number.isFinite(base.evChargingKw)
				? base.evChargingKw
				: base.consumers.evCharging
					? CONFIG_LIMITS.evChargingKw.max
					: 0;
		const batteryStoredKwh =
			base.batteryCapacityKwh <= 0
				? 0
				: typeof base.batteryStoredKwh === 'number' && Number.isFinite(base.batteryStoredKwh)
					? Math.min(base.batteryCapacityKwh, Math.max(0, base.batteryStoredKwh))
					: Math.round(((base.batteryCapacityKwh * base.batterySocPercent) / 100) * 1000) / 1000;
		return {
			pvKwp: base.pvKwp,
			batteryCapacityKwh: base.batteryCapacityKwh,
			batterySocPercent: base.batterySocPercent,
			batteryStoredKwh,
			baseLoadKw: base.baseLoadKw,
			evChargingKw: base.consumers.evCharging ? evChargingKw : 0,
			consumers: { ...base.consumers }
		};
	}

	// svelte-ignore state_referenced_locally
	let config = $state<EnergySystemConfig>(
		cloneConfig(initialScenario?.config ?? initialLiveState?.config)
	);
	// svelte-ignore state_referenced_locally
	let lastNonZeroEvKw = $state(
		config.evChargingKw > 0 ? config.evChargingKw : CONFIG_LIMITS.evChargingKw.max
	);
	// svelte-ignore state_referenced_locally
	let name = $state(initialScenario?.name ?? '');
	// svelte-ignore state_referenced_locally
	let location = $state(initialScenario?.location ?? initialLiveState?.location ?? weather.location);
	// svelte-ignore state_referenced_locally
	let description = $state(initialScenario?.description ?? '');
	// svelte-ignore state_referenced_locally
	let status = $state<ScenarioStatus>(initialScenario?.status ?? 'gespeichert');

	// svelte-ignore state_referenced_locally
	let currentWeather = $state<WeatherProfile>(weather);
	// svelte-ignore state_referenced_locally
	let selectedLocation = $state<LocationSelection>({
		label:
			initialScenario?.location ??
			initialLiveState?.location ??
			weather.location ??
			DEFAULT_LOCATION.label,
		latitude: initialLiveState?.latitude ?? weather.latitude ?? DEFAULT_LOCATION.latitude,
		longitude: initialLiveState?.longitude ?? weather.longitude ?? DEFAULT_LOCATION.longitude
	});
	let refreshingWeather = $state(false);

	// Live-Telemetrie-Status (nur im Cockpit-Modus aktiv)
	let rawTelemetrySyncStatus = $state<TelemetrySyncState>('idle');
	let telemetrySyncStatus = $derived<TelemetrySyncState>(
		dbConfigured ? rawTelemetrySyncStatus : 'offline'
	);
	let lastTelemetrySyncAt = $state<string | null>(null);
	let telemetrySyncError = $state<string | null>(null);
	let latestTelemetrySample = $state<TelemetrySampleDTO | null>(null);
	let chartRefreshToken = $state(0);

	// Bestätigungsdialog für PV-Leistungs- oder Standortänderung (setzt Verlaufsdaten zurück)
	type PendingResetAction =
		| { type: 'pv'; currentPvKwp: number; nextPvKwp: number }
		| { type: 'location'; currentLocation: string; nextLocation: LocationSelection };

	let pendingReset = $state<PendingResetAction | null>(null);
	let resettingTelemetry = $state(false);
	let resetError = $state<string | null>(null);
	let resetToast = $state<{ id: number; message: string } | null>(null);
	let skipNextAutoPush = false;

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

	let summary = $derived(calculateEnergyFlow(config, currentWeather));

	let telemetrySignature = $derived(
		[
			summary.solarKw,
			summary.totalConsumptionKw,
			summary.houseConsumptionKw,
			summary.wallboxKw,
			summary.batteryStoredKwh,
			summary.batteryPowerKw,
			summary.batteryMode,
			summary.gridPowerKw,
			summary.autarkyPercent,
			config.pvKwp,
			config.batteryCapacityKwh,
			config.batterySocPercent,
			config.baseLoadKw,
			config.evChargingKw,
			config.consumers.light,
			config.consumers.cooking,
			config.consumers.washingMachine,
			config.consumers.evCharging,
			location
		].join('|')
	);

	function buildTelemetryPayload(source: TelemetrySource): TelemetrySampleInput {
		const gridImportKw = summary.gridPowerKw < 0 ? Math.abs(summary.gridPowerKw) : 0;
		return {
			siteId: telemetrySiteId,
			solarKw: summary.solarKw,
			consumptionTotalKw: summary.totalConsumptionKw,
			houseConsumptionKw: summary.houseConsumptionKw,
			evChargerKw: summary.wallboxKw,
			batteryKwh: summary.batteryStoredKwh,
			batteryCapacityKwh: config.batteryCapacityKwh,
			batterySocPercent: config.batterySocPercent,
			batteryPowerKw: summary.batteryPowerKw,
			batteryMode: summary.batteryMode,
			gridKw: summary.gridPowerKw,
			gridImportKw,
			autarkyPct: summary.autarkyPercent,
			pvKwp: config.pvKwp,
			baseLoadKw: config.baseLoadKw,
			location,
			latitude: selectedLocation.latitude,
			longitude: selectedLocation.longitude,
			consumers: { ...config.consumers },
			source
		};
	}

	async function pushTelemetry(source: TelemetrySource): Promise<void> {
		if (mode !== 'cockpit' || !dbConfigured) return;

		if (source === 'ui-change') {
			rawTelemetrySyncStatus = 'syncing';
		}

		const payload = buildTelemetryPayload(source);
		try {
			const res = await fetch('/api/telemetry/ingest', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const data = (await res.json()) as TelemetryIngestResponse & { message?: string };

			if (!res.ok || !data.ok) {
				rawTelemetrySyncStatus = 'error';
				telemetrySyncError =
					data.message ?? 'Live-Snapshot konnte nicht in MongoDB gespeichert werden.';
				return;
			}

			rawTelemetrySyncStatus = 'live';
			telemetrySyncError = null;
			lastTelemetrySyncAt = data.syncedAt;
			if (!data.deduplicated) {
				latestTelemetrySample = {
					siteId: data.siteId,
					timestamp: data.timestamp,
					solarKw: payload.solarKw,
					consumptionTotalKw: payload.consumptionTotalKw ?? summary.totalConsumptionKw,
					houseConsumptionKw: payload.houseConsumptionKw,
					evChargerKw: payload.evChargerKw,
					batteryKwh: payload.batteryKwh,
					batteryCapacityKwh: payload.batteryCapacityKwh,
					batterySocPercent: payload.batterySocPercent,
					batteryPowerKw: payload.batteryPowerKw,
					batteryMode: payload.batteryMode,
					gridKw: payload.gridKw,
					gridImportKw: payload.gridImportKw,
					autarkyPct: payload.autarkyPct,
					pvKwp: payload.pvKwp,
					baseLoadKw: payload.baseLoadKw,
					location: payload.location,
					source
				};
				chartRefreshToken += 1;
			}
		} catch {
			rawTelemetrySyncStatus = 'error';
			telemetrySyncError = 'Netzwerkfehler beim Speichern der Live-Telemetrie.';
		}
	}

	async function pollLatestTelemetry(): Promise<void> {
		if (mode !== 'cockpit' || !dbConfigured) return;

		try {
			const params = new URLSearchParams({ siteId: telemetrySiteId });
			const res = await fetch(`/api/telemetry/latest?${params.toString()}`, {
				cache: 'no-store'
			});
			const data = (await res.json()) as TelemetryLatestResponse;

			if (!res.ok || !data.connected) {
				rawTelemetrySyncStatus = 'error';
				telemetrySyncError = data.error ?? 'MongoDB-Status konnte nicht abgefragt werden.';
				return;
			}

			rawTelemetrySyncStatus = 'live';
			telemetrySyncError = null;
			lastTelemetrySyncAt = data.syncedAt;
			if (data.sample) {
				latestTelemetrySample = data.sample;
			}
			// Fortschreibung des Batterieladestands aus dem 5-Minuten-Hintergrund-Tick übernehmen
			if (data.state && !pendingReset && !resettingTelemetry) {
				const remoteKwh = data.state.batteryKwh;
				const remoteSoc = data.state.config.batterySocPercent;
				const localKwh = config.batteryStoredKwh ?? summary.batteryStoredKwh;
				if (Math.abs(remoteKwh - localKwh) >= 0.005 || remoteSoc !== config.batterySocPercent) {
					skipNextAutoPush = true;
					config.batteryStoredKwh = remoteKwh;
					config.batterySocPercent = remoteSoc;
				}
			}
		} catch {
			rawTelemetrySyncStatus = 'error';
			telemetrySyncError = 'Netzwerkfehler beim Abrufen der Live-Telemetrie.';
		}
	}

	// Debounced Push bei Änderungen an Verbrauchern, Grundlast oder Speicher (Verlauf läuft nahtlos weiter)
	let previousTelemetrySignature: string | null = null;
	$effect(() => {
		const currentSignature = telemetrySignature;
		if (mode !== 'cockpit' || !dbConfigured) return;

		if (previousTelemetrySignature === null) {
			previousTelemetrySignature = currentSignature;
			return;
		}
		if (currentSignature === previousTelemetrySignature) return;
		previousTelemetrySignature = currentSignature;

		if (skipNextAutoPush) {
			skipNextAutoPush = false;
			return;
		}

		const timer = setTimeout(() => {
			void pushTelemetry('ui-change');
		}, 800);

		return () => clearTimeout(timer);
	});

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

	function isSameLocation(a: LocationSelection, b: LocationSelection): boolean {
		return (
			Math.abs(a.latitude - b.latitude) < 0.001 &&
			Math.abs(a.longitude - b.longitude) < 0.001 &&
			a.label === b.label
		);
	}

	async function handleLocationSelect(next: LocationSelection): Promise<boolean> {
		if (mode === 'cockpit' && !isSameLocation(next, selectedLocation)) {
			resetError = null;
			pendingReset = {
				type: 'location',
				currentLocation: selectedLocation.label,
				nextLocation: next
			};
			return true;
		}

		const ok = await fetchWeatherForLocation(next, true);
		if (ok) {
			saveStoredLocation(selectedLocation);
		}
		return ok;
	}

	function handleRequestPvChange(nextPvKwp: number) {
		if (Math.abs(nextPvKwp - config.pvKwp) <= 0.001) return;
		resetError = null;
		pendingReset = {
			type: 'pv',
			currentPvKwp: config.pvKwp,
			nextPvKwp
		};
	}

	function cancelPendingReset() {
		if (resettingTelemetry) return;
		pendingReset = null;
		resetError = null;
	}

	async function confirmPendingReset() {
		if (!pendingReset || resettingTelemetry) return;

		const actionToApply = pendingReset;
		resettingTelemetry = true;
		resetError = null;

		const nextConfig: EnergySystemConfig =
			actionToApply.type === 'pv'
				? { ...cloneConfig(config), pvKwp: actionToApply.nextPvKwp }
				: cloneConfig(config);
		const nextLoc: LocationSelection =
			actionToApply.type === 'location' ? actionToApply.nextLocation : selectedLocation;

		try {
			if (dbConfigured) {
				const res = await fetch('/api/telemetry/reset', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						siteId: telemetrySiteId,
						reason: actionToApply.type === 'pv' ? 'pv-change' : 'location-change',
						config: nextConfig,
						location: nextLoc.label,
						latitude: nextLoc.latitude,
						longitude: nextLoc.longitude
					})
				});
				const payload = (await res.json()) as TelemetryResetResponse & { message?: string };

				if (!res.ok || !payload.ok) {
					resetError =
						payload.message ??
						'Zurücksetzen der Verlaufsdaten in MongoDB fehlgeschlagen. Bitte erneut versuchen.';
					return;
				}

				latestTelemetrySample = payload.sample;
				lastTelemetrySyncAt = payload.resetAt;
				rawTelemetrySyncStatus = 'live';
				telemetrySyncError = null;
			}

			skipNextAutoPush = true;
			if (actionToApply.type === 'pv') {
				config.pvKwp = nextConfig.pvKwp;
				const formattedPv = Number.isInteger(nextConfig.pvKwp)
					? `${nextConfig.pvKwp}`
					: nextConfig.pvKwp.toFixed(1);
				resetToast = {
					id: Date.now(),
					message: `Solarleistung auf ${formattedPv} kWp geändert – Verlaufsdaten wurden zurückgesetzt.`
				};
			} else {
				const weatherOk = await fetchWeatherForLocation(nextLoc, true);
				if (weatherOk) {
					saveStoredLocation(selectedLocation);
				} else {
					selectedLocation = nextLoc;
					location = nextLoc.label;
					saveStoredLocation(nextLoc);
				}
				resetToast = {
					id: Date.now(),
					message: `Standort auf ${selectedLocation.label} geändert – Verlaufsdaten wurden zurückgesetzt.`
				};
			}

			chartRefreshToken += 1;
			pendingReset = null;
		} catch {
			resetError = 'Netzwerkfehler beim Zurücksetzen der Verlaufsdaten.';
		} finally {
			resettingTelemetry = false;
		}
	}

	onMount(() => {
		if (!initialScenario) {
			if (initialLiveState) {
				// Persistierten Live-Standort aus MongoDB im localStorage spiegeln
				saveStoredLocation(selectedLocation);
			} else {
				const stored = loadStoredLocation();
				if (stored && !isSameLocation(stored, selectedLocation)) {
					void fetchWeatherForLocation(stored, false);
				}
			}
		}

		if (mode !== 'cockpit' || !dbConfigured) {
			return;
		}

		// Initialen Status abrufen und deduplizierten Start-Heartbeat absetzen
		void pollLatestTelemetry();
		void pushTelemetry('heartbeat');

		// Kurzes Polling (20 s) für Live-Status-Updates & Hintergrund-Batterie-Fortschreibung
		const latestPollTimer = setInterval(() => {
			if (document.visibilityState === 'visible') {
				void pollLatestTelemetry();
			}
		}, 20_000);

		// Fallback-Heartbeat (60 s), serverseitig dedupliziert gegen Multi-Tab-Duplikate
		const heartbeatTimer = setInterval(() => {
			if (document.visibilityState === 'visible') {
				void pushTelemetry('heartbeat');
			}
		}, 60_000);

		// Live-Wetter alle 5 Minuten aktualisieren, damit Solarertrag im offenen Tab live bleibt
		const weatherTimer = setInterval(() => {
			if (document.visibilityState === 'visible') {
				skipNextAutoPush = true;
				void fetchWeatherForLocation(selectedLocation, false);
			}
		}, 5 * 60_000);

		// Direkt nach jeder 5-Minuten-Grenze (:00, :05, :10 ...) den neuen Batteriestand synchronisieren
		let boundarySyncTimer: ReturnType<typeof setTimeout> | undefined;
		const scheduleBoundarySync = () => {
			const delayMs = msUntilNext5MinuteBoundary() + 2_500;
			boundarySyncTimer = setTimeout(() => {
				if (document.visibilityState === 'visible') {
					void pollLatestTelemetry();
				}
				scheduleBoundarySync();
			}, delayMs);
		};
		scheduleBoundarySync();

		const onVisibilityChange = () => {
			if (document.visibilityState === 'visible') {
				void pollLatestTelemetry();
			}
		};
		document.addEventListener('visibilitychange', onVisibilityChange);

		return () => {
			clearInterval(latestPollTimer);
			clearInterval(heartbeatTimer);
			clearInterval(weatherTimer);
			if (boundarySyncTimer) clearTimeout(boundarySyncTimer);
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
		const defaults = createDefaultConfig();
		if (mode === 'cockpit') {
			// Im Live-Cockpit bleibt pvKwp geschützt (Änderung nur mit Bestätigung & Verlaufs-Reset)
			config = {
				...defaults,
				pvKwp: config.pvKwp
			};
			location = currentWeather.location;
		} else {
			config = defaults;
		}
		lastNonZeroEvKw = CONFIG_LIMITS.evChargingKw.max;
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

		<div class="flex flex-wrap items-center gap-2">
			{#if mode === 'cockpit'}
				<div
					class="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs shadow-xs {telemetrySyncStatus ===
					'error'
						? 'border-rose-200 bg-rose-50 text-rose-700'
						: telemetrySyncStatus === 'offline'
							? 'border-amber-200 bg-amber-50 text-amber-800'
							: 'border-slate-200 bg-white text-slate-600'}"
				>
					<span
						class="inline-flex items-center gap-1.5 font-semibold {telemetrySyncStatus === 'error'
							? 'text-rose-700'
							: telemetrySyncStatus === 'offline'
								? 'text-amber-700'
								: telemetrySyncStatus === 'syncing'
									? 'text-blue-600'
									: 'text-emerald-600'}"
					>
						<span
							class="h-2 w-2 rounded-full {telemetrySyncStatus === 'error'
								? 'bg-rose-500'
								: telemetrySyncStatus === 'offline'
									? 'bg-amber-500'
									: telemetrySyncStatus === 'syncing'
										? 'animate-pulse bg-blue-500'
										: 'bg-emerald-500'}"
						></span>
						{#if telemetrySyncStatus === 'error'}
							MongoDB Fehler
						{:else if telemetrySyncStatus === 'offline'}
							Offline-Modus
						{:else if telemetrySyncStatus === 'syncing'}
							Sync…
						{:else}
							Live · MongoDB
						{/if}
					</span>
					{#if lastTelemetrySyncAt && telemetrySyncStatus !== 'error' && telemetrySyncStatus !== 'offline'}
						<span class="text-slate-400">
							{formatZurichTime(lastTelemetrySyncAt, { withSeconds: true })}
						</span>
					{/if}
				</div>
			{/if}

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
				onRequestPvChange={mode === 'cockpit' ? handleRequestPvChange : undefined}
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

			{#if mode === 'cockpit'}
				<EnergyHistoryChart
					siteId={telemetrySiteId}
					{dbConfigured}
					syncStatus={telemetrySyncStatus}
					lastSyncAt={lastTelemetrySyncAt}
					syncError={telemetrySyncError}
					latestSample={latestTelemetrySample}
					batteryCapacityKwh={config.batteryCapacityKwh}
					refreshToken={chartRefreshToken}
				/>
			{/if}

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

{#if pendingReset}
	<ConfirmResetModal
		open={true}
		title={pendingReset.type === 'pv'
			? 'Solarleistung ändern & Daten zurücksetzen?'
			: 'Standort ändern & Daten zurücksetzen?'}
		description={pendingReset.type === 'pv'
			? 'Möchtest du die installierte Solarleistung wirklich ändern? Die Anlage startet danach mit einer neuen Messreihe.'
			: 'Möchtest du den Standort deiner Anlage wirklich ändern? Wetter- und Verlaufsdaten werden für den neuen Standort neu aufgebaut.'}
		fromLabel={pendingReset.type === 'pv'
			? `${Number.isInteger(pendingReset.currentPvKwp) ? pendingReset.currentPvKwp : pendingReset.currentPvKwp.toFixed(1)} kWp`
			: pendingReset.currentLocation}
		toLabel={pendingReset.type === 'pv'
			? `${Number.isInteger(pendingReset.nextPvKwp) ? pendingReset.nextPvKwp : pendingReset.nextPvKwp.toFixed(1)} kWp`
			: pendingReset.nextLocation.label}
		loading={resettingTelemetry}
		error={resetError}
		onConfirm={confirmPendingReset}
		onCancel={cancelPendingReset}
	/>
{/if}

{#if resetToast}
	{#key resetToast.id}
		<ToastNotification variant="info" message={resetToast.message} />
	{/key}
{/if}
