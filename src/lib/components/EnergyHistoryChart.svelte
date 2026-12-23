<script lang="ts">
	import { onMount } from 'svelte';
	import {
		BUCKET_DURATION_MS,
		TELEMETRY_RANGES,
		formatZurichBucketRange,
		formatZurichTime,
		msUntilNext5MinuteBoundary,
		type TelemetryBucket5m,
		type TelemetryRange,
		type TelemetrySampleDTO,
		type TelemetrySeriesResponse
	} from '#lib/energy/telemetry.ts';

	export type TelemetrySyncState = 'idle' | 'syncing' | 'live' | 'error' | 'offline';

	interface Props {
		siteId: string;
		dbConfigured?: boolean;
		syncStatus: TelemetrySyncState;
		lastSyncAt: string | null;
		syncError: string | null;
		latestSample: TelemetrySampleDTO | null;
		batteryCapacityKwh: number;
		refreshToken?: number;
	}

	let {
		siteId,
		dbConfigured = true,
		syncStatus,
		lastSyncAt,
		syncError,
		latestSample,
		batteryCapacityKwh,
		refreshToken = 0
	}: Props = $props();

	const RANGE_LABELS: Record<TelemetryRange, string> = {
		'6h': '6 Std.',
		'24h': '24 Std.',
		'7d': '7 Tage'
	};

	const SVG_WIDTH = 820;
	const SVG_HEIGHT = 296;
	const PAD_LEFT = 52;
	const PAD_RIGHT = 54;
	const PAD_TOP = 20;
	const PAD_BOTTOM = 36;
	const PLOT_W = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
	const PLOT_H = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

	let selectedRange = $state<TelemetryRange>('24h');
	let buckets = $state<TelemetryBucket5m[]>([]);
	let rangeFromIso = $state<string>('');
	let rangeToIso = $state<string>('');
	let initialLoading = $state(true);
	let refreshing = $state(false);
	let seriesError = $state<string | null>(null);
	let seriesConnected = $state(true);
	let hoveredIndex = $state<number | null>(null);
	let activeRequestId = 0;

	function niceAxisMax(rawMax: number, minimum: number): number {
		const target = Math.max(rawMax, minimum);
		const magnitude = Math.pow(10, Math.floor(Math.log10(target)));
		const normalized = target / magnitude;
		let nice = 10;
		if (normalized <= 1.2) nice = 1.2;
		else if (normalized <= 1.5) nice = 1.5;
		else if (normalized <= 2) nice = 2;
		else if (normalized <= 2.5) nice = 2.5;
		else if (normalized <= 4) nice = 4;
		else if (normalized <= 5) nice = 5;
		else if (normalized <= 6) nice = 6;
		else if (normalized <= 8) nice = 8;
		return Math.ceil(nice * magnitude * 10) / 10;
	}

	async function loadSeries(targetRange: TelemetryRange = selectedRange): Promise<void> {
		if (!dbConfigured) {
			initialLoading = false;
			seriesConnected = false;
			seriesError = 'MongoDB ist nicht konfiguriert.';
			return;
		}

		const requestId = ++activeRequestId;
		refreshing = true;

		try {
			const params = new URLSearchParams({
				range: targetRange,
				interval: '5m',
				siteId
			});
			const res = await fetch(`/api/telemetry/series?${params.toString()}`, {
				cache: 'no-store'
			});
			const payload = (await res.json()) as TelemetrySeriesResponse;

			if (requestId !== activeRequestId) return;

			if (!res.ok || !payload.connected) {
				seriesConnected = false;
				seriesError = payload.error ?? 'Zeitreihe konnte nicht aus MongoDB geladen werden.';
			} else {
				seriesConnected = true;
				seriesError = null;
				buckets = payload.buckets ?? [];
				rangeFromIso = payload.from;
				rangeToIso = payload.to;
				if (hoveredIndex !== null && hoveredIndex >= buckets.length) {
					hoveredIndex = null;
				}
			}
		} catch {
			if (requestId !== activeRequestId) return;
			seriesConnected = false;
			seriesError = 'Netzwerkfehler beim Laden der 5-Minuten-Zeitreihe.';
		} finally {
			if (requestId === activeRequestId) {
				initialLoading = false;
				refreshing = false;
			}
		}
	}

	function selectRange(nextRange: TelemetryRange) {
		if (selectedRange === nextRange) return;
		selectedRange = nextRange;
		hoveredIndex = null;
		void loadSeries(nextRange);
	}

	// Sanfter Refresh ohne Flackern, wenn ein neuer Ingest im Cockpit abgeschlossen wurde
	let previousRefreshToken = 0;
	$effect(() => {
		const token = refreshToken;
		if (token > 0 && token !== previousRefreshToken) {
			previousRefreshToken = token;
			void loadSeries(selectedRange);
		}
	});

	onMount(() => {
		void loadSeries(selectedRange);

		// 60-Sekunden-Auto-Refresh (pausiert im Hintergrundtab)
		const refreshInterval = setInterval(() => {
			if (document.visibilityState === 'visible') {
				void loadSeries(selectedRange);
			}
		}, 60_000);

		// Sauberer Rollover direkt nach jeder 5-Minuten-Grenze (:00, :05, :10 ...)
		let rolloverTimer: ReturnType<typeof setTimeout> | undefined;
		const scheduleNextRollover = () => {
			const delayMs = msUntilNext5MinuteBoundary() + 1_500;
			rolloverTimer = setTimeout(() => {
				if (document.visibilityState === 'visible') {
					void loadSeries(selectedRange);
				}
				scheduleNextRollover();
			}, delayMs);
		};
		scheduleNextRollover();

		const handleVisibilityChange = () => {
			if (document.visibilityState === 'visible') {
				void loadSeries(selectedRange);
			}
		};
		document.addEventListener('visibilitychange', handleVisibilityChange);

		return () => {
			clearInterval(refreshInterval);
			if (rolloverTimer) clearTimeout(rolloverTimer);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		};
	});

	let chartBounds = $derived.by(() => {
		const nowMs = Date.now();
		const fallbackSpan =
			selectedRange === '6h'
				? 6 * 3600_000
				: selectedRange === '7d'
					? 7 * 24 * 3600_000
					: 24 * 3600_000;
		const parsedFrom = rangeFromIso ? new Date(rangeFromIso).getTime() : nowMs - fallbackSpan;
		const parsedTo = rangeToIso ? new Date(rangeToIso).getTime() : nowMs;
		const fromMs = Number.isFinite(parsedFrom) ? parsedFrom : nowMs - fallbackSpan;
		const toMs = Number.isFinite(parsedTo) && parsedTo > fromMs ? parsedTo : fromMs + fallbackSpan;

		let maxKwRaw = 0;
		let maxKwhRaw = Math.max(0, batteryCapacityKwh);
		for (const bucket of buckets) {
			if (bucket.solarKwAvg > maxKwRaw) maxKwRaw = bucket.solarKwAvg;
			if (bucket.consumptionTotalKwAvg > maxKwRaw) maxKwRaw = bucket.consumptionTotalKwAvg;
			if (bucket.batteryKwhLast > maxKwhRaw) maxKwhRaw = bucket.batteryKwhLast;
			if (typeof bucket.batteryCapacityKwhLast === 'number' && bucket.batteryCapacityKwhLast > maxKwhRaw) {
				maxKwhRaw = bucket.batteryCapacityKwhLast;
			}
		}

		return {
			fromMs,
			toMs,
			maxKw: niceAxisMax(maxKwRaw * 1.12, 4),
			maxKwh: niceAxisMax(maxKwhRaw * 1.1, 10)
		};
	});

	function xForTime(ms: number): number {
		const span = Math.max(1, chartBounds.toMs - chartBounds.fromMs);
		const ratio = Math.min(1, Math.max(0, (ms - chartBounds.fromMs) / span));
		return PAD_LEFT + ratio * PLOT_W;
	}

	function yForKw(kw: number): number {
		const ratio = Math.min(1, Math.max(0, kw / chartBounds.maxKw));
		return PAD_TOP + PLOT_H - ratio * PLOT_H;
	}

	function yForKwh(kwh: number): number {
		const ratio = Math.min(1, Math.max(0, kwh / chartBounds.maxKwh));
		return PAD_TOP + PLOT_H - ratio * PLOT_H;
	}

	interface PlottedPoint {
		index: number;
		bucket: TelemetryBucket5m;
		timeMs: number;
		x: number;
		solarY: number;
		consumptionY: number;
		batteryY: number;
	}

	let points = $derived.by<PlottedPoint[]>(() =>
		buckets.map((bucket, index) => {
			const timeMs = new Date(bucket.bucketStart).getTime();
			return {
				index,
				bucket,
				timeMs,
				x: xForTime(timeMs),
				solarY: yForKw(bucket.solarKwAvg),
				consumptionY: yForKw(bucket.consumptionTotalKwAvg),
				batteryY: yForKwh(bucket.batteryKwhLast)
			};
		})
	);

	// Unterbricht Linien bei Lücken > 15 Minuten (3 Buckets), damit fehlende Daten nicht künstlich interpoliert werden
	const GAP_BREAK_MS = BUCKET_DURATION_MS * 3;

	function buildLinePath(pts: PlottedPoint[], getY: (p: PlottedPoint) => number): string {
		if (pts.length === 0) return '';
		let path = '';
		for (let i = 0; i < pts.length; i++) {
			const pt = pts[i];
			const prev = i > 0 ? pts[i - 1] : null;
			const isNewSegment = !prev || pt.timeMs - prev.timeMs > GAP_BREAK_MS;
			path += `${isNewSegment ? 'M' : 'L'}${pt.x.toFixed(1)},${getY(pt).toFixed(1)} `;
		}
		return path.trim();
	}

	function buildAreaPath(pts: PlottedPoint[], getY: (p: PlottedPoint) => number): string {
		if (pts.length < 2) return '';
		const baseY = (PAD_TOP + PLOT_H).toFixed(1);
		let path = '';
		let segment: PlottedPoint[] = [];

		const flush = () => {
			if (segment.length >= 2) {
				const first = segment[0];
				const last = segment[segment.length - 1];
				path += `M${first.x.toFixed(1)},${baseY} `;
				for (const pt of segment) {
					path += `L${pt.x.toFixed(1)},${getY(pt).toFixed(1)} `;
				}
				path += `L${last.x.toFixed(1)},${baseY} Z `;
			}
			segment = [];
		};

		for (let i = 0; i < pts.length; i++) {
			const pt = pts[i];
			const prev = i > 0 ? pts[i - 1] : null;
			if (prev && pt.timeMs - prev.timeMs > GAP_BREAK_MS) {
				flush();
			}
			segment.push(pt);
		}
		flush();

		return path.trim();
	}

	let solarLinePath = $derived(buildLinePath(points, (p) => p.solarY));
	let solarAreaPath = $derived(buildAreaPath(points, (p) => p.solarY));
	let consumptionLinePath = $derived(buildLinePath(points, (p) => p.consumptionY));
	let batteryLinePath = $derived(buildLinePath(points, (p) => p.batteryY));

	const Y_TICK_STEPS = [0, 0.25, 0.5, 0.75, 1] as const;

	let yTicks = $derived(
		Y_TICK_STEPS.map((ratio) => ({
			y: PAD_TOP + PLOT_H - ratio * PLOT_H,
			kwLabel: (chartBounds.maxKw * ratio).toFixed(chartBounds.maxKw < 5 ? 1 : 0),
			kwhLabel: (chartBounds.maxKwh * ratio).toFixed(0)
		}))
	);

	let xTicks = $derived.by(() => {
		const count = 6;
		const span = chartBounds.toMs - chartBounds.fromMs;
		const withDate = selectedRange === '7d';
		return Array.from({ length: count }, (_, idx) => {
			const ratio = idx / (count - 1);
			const ms = chartBounds.fromMs + span * ratio;
			return {
				x: PAD_LEFT + ratio * PLOT_W,
				label: formatZurichTime(new Date(ms), { withDate })
			};
		});
	});

	let activePoint = $derived(
		hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < points.length
			? points[hoveredIndex]
			: null
	);

	let totalSamplesInWindow = $derived(
		buckets.reduce((sum, bucket) => sum + bucket.sampleCount, 0)
	);

	let effectiveStatus = $derived.by<TelemetrySyncState>(() => {
		if (!dbConfigured) return 'offline';
		if (!seriesConnected || syncStatus === 'error') return 'error';
		if (syncStatus === 'syncing' || refreshing) return 'syncing';
		if (syncStatus === 'live' || seriesConnected) return 'live';
		return 'idle';
	});

	let effectiveErrorMessage = $derived(syncError ?? seriesError);

	let lastSyncLabel = $derived(
		lastSyncAt ? formatZurichTime(lastSyncAt, { withSeconds: true }) : null
	);

	function handlePointerMove(event: PointerEvent) {
		if (points.length === 0) {
			hoveredIndex = null;
			return;
		}

		const svg = event.currentTarget as SVGSVGElement;
		const rect = svg.getBoundingClientRect();
		if (rect.width <= 0) return;

		const svgX = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
		if (svgX < PAD_LEFT - 12 || svgX > PAD_LEFT + PLOT_W + 12) {
			hoveredIndex = null;
			return;
		}

		let nearestIdx = 0;
		let minDist = Number.POSITIVE_INFINITY;
		for (let i = 0; i < points.length; i++) {
			const dist = Math.abs(points[i].x - svgX);
			if (dist < minDist) {
				minDist = dist;
				nearestIdx = i;
			}
		}

		hoveredIndex = nearestIdx;
	}

	function handlePointerLeave() {
		hoveredIndex = null;
	}

	let tooltipOnLeft = $derived(
		activePoint ? activePoint.x > PAD_LEFT + PLOT_W * 0.62 : false
	);
</script>

<section
	class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6"
	aria-labelledby="energy-history-heading"
>
	<!-- Kopfzeile: Titel, MongoDB-Status-Badge & Range-Umschalter -->
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<div class="flex flex-wrap items-center gap-2.5">
				<h2
					id="energy-history-heading"
					class="text-base font-bold tracking-tight text-slate-900"
				>
					Verlauf (5-Minuten-Intervalle)
				</h2>

				{#if effectiveStatus === 'live'}
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700"
					>
						<span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
						Live · MongoDB
					</span>
				{:else if effectiveStatus === 'syncing'}
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700"
					>
						<span class="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500"></span>
						Synchronisiere…
					</span>
				{:else if effectiveStatus === 'offline'}
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700"
					>
						<span class="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
						MongoDB nicht konfiguriert
					</span>
				{:else if effectiveStatus === 'error'}
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700"
					>
						<span class="h-1.5 w-1.5 rounded-full bg-rose-500"></span>
						Sync-Fehler
					</span>
				{/if}
			</div>

			<p class="mt-1 text-xs text-slate-500">
				Solarertrag, Gesamtverbrauch (kW) und Batteriespeicher (kWh) · Zeitzone Europe/Zurich
				{#if lastSyncLabel}
					· Letzter Sync: <span class="font-medium text-slate-700">{lastSyncLabel} Uhr</span>
				{/if}
			</p>
		</div>

		<div class="flex items-center gap-2">
			<div
				class="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5"
				role="group"
				aria-label="Zeitraum wählen"
			>
				{#each TELEMETRY_RANGES as rangeOption (rangeOption)}
					<button
						type="button"
						onclick={() => selectRange(rangeOption)}
						class="rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors {selectedRange ===
						rangeOption
							? 'bg-white text-slate-900 shadow-xs'
							: 'text-slate-500 hover:text-slate-800'}"
						aria-pressed={selectedRange === rangeOption}
					>
						{RANGE_LABELS[rangeOption]}
					</button>
				{/each}
			</div>

			<button
				type="button"
				onclick={() => void loadSeries(selectedRange)}
				disabled={refreshing || !dbConfigured}
				class="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
				title="Zeitreihe jetzt aktualisieren"
				aria-label="Zeitreihe jetzt aktualisieren"
			>
				<svg
					class="h-3.5 w-3.5 {refreshing ? 'animate-spin' : ''}"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true"
				>
					<path
						d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				<span class="hidden sm:inline">Aktualisieren</span>
			</button>
		</div>
	</div>

	{#if effectiveErrorMessage && effectiveStatus === 'error'}
		<div
			class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800"
			role="alert"
		>
			{effectiveErrorMessage}
		</div>
	{/if}

	<!-- Kompakte Live-Übersicht aus MongoDB -->
	<div class="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
		<div class="rounded-xl border border-slate-100 bg-[#f7f9fb] px-3.5 py-2.5">
			<p class="text-[11px] font-medium text-slate-500">Solar (letzter Stand)</p>
			<p class="mt-0.5 text-sm font-bold text-amber-600">
				{latestSample ? `${latestSample.solarKw.toFixed(1)} kW` : '–'}
			</p>
		</div>
		<div class="rounded-xl border border-slate-100 bg-[#f7f9fb] px-3.5 py-2.5">
			<p class="text-[11px] font-medium text-slate-500">Verbrauch Total</p>
			<p class="mt-0.5 text-sm font-bold text-blue-600">
				{latestSample ? `${latestSample.consumptionTotalKw.toFixed(1)} kW` : '–'}
			</p>
		</div>
		<div class="rounded-xl border border-slate-100 bg-[#f7f9fb] px-3.5 py-2.5">
			<p class="text-[11px] font-medium text-slate-500">Batteriespeicher</p>
			<p class="mt-0.5 text-sm font-bold text-emerald-600">
				{latestSample ? `${latestSample.batteryKwh.toFixed(1)} kWh` : '–'}
			</p>
		</div>
		<div class="rounded-xl border border-slate-100 bg-[#f7f9fb] px-3.5 py-2.5">
			<p class="text-[11px] font-medium text-slate-500">5-Min-Buckets ({RANGE_LABELS[selectedRange]})</p>
			<p class="mt-0.5 text-sm font-bold text-slate-900">
				{buckets.length}
				<span class="text-xs font-normal text-slate-500">
					({totalSamplesInWindow} {totalSamplesInWindow === 1 ? 'Messpunkt' : 'Messpunkte'})
				</span>
			</p>
		</div>
	</div>

	<!-- Chart-Bereich -->
	<div class="relative mt-4 rounded-2xl bg-[#f7f9fb] p-3 sm:p-4">
		{#if initialLoading}
			<div class="flex h-64 items-center justify-center text-xs text-slate-500">
				Lade 5-Minuten-Zeitreihe aus MongoDB…
			</div>
		{:else if buckets.length === 0}
			<div class="flex h-56 flex-col items-center justify-center gap-1.5 text-center">
				<p class="text-sm font-semibold text-slate-700">
					Noch keine 5-Minuten-Daten im Zeitraum ({RANGE_LABELS[selectedRange]})
				</p>
				<p class="max-w-md text-xs text-slate-500">
					{#if !dbConfigured}
						Hinterlege <code>MONGODB_URI</code> in <code>.env</code>, um Live-Messwerte dauerhaft
						aufzuzeichnen.
					{:else}
						Sobald sich Regler oder Verbraucher ändern oder der automatische Heartbeat eintrifft,
						erscheinen hier die 5-Minuten-Aggregate aus MongoDB.
					{/if}
				</p>
			</div>
		{:else}
			<div class="relative">
				<svg
					viewBox="0 0 {SVG_WIDTH} {SVG_HEIGHT}"
					class="h-auto w-full select-none overflow-visible"
					role="img"
					aria-label="5-Minuten-Verlaufsdiagramm für Solarertrag, Gesamtverbrauch und Batteriespeicher"
					onpointermove={handlePointerMove}
					onpointerleave={handlePointerLeave}
				>
					<defs>
						<linearGradient id="entraikSolarAreaGrad" x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stop-color="#f59e0b" stop-opacity="0.22" />
							<stop offset="100%" stop-color="#f59e0b" stop-opacity="0.01" />
						</linearGradient>
					</defs>

					<!-- Achsentitel -->
					<text
						x={PAD_LEFT - 8}
						y={12}
						text-anchor="end"
						class="fill-slate-400 text-[10px] font-semibold"
					>
						kW
					</text>
					<text
						x={SVG_WIDTH - PAD_RIGHT + 8}
						y={12}
						text-anchor="start"
						class="fill-emerald-600 text-[10px] font-semibold"
					>
						kWh
					</text>

					<!-- Horizontale Gitterlinien + linke (kW) & rechte (kWh) Y-Achse -->
					{#each yTicks as tick (tick.y)}
						<line
							x1={PAD_LEFT}
							y1={tick.y}
							x2={PAD_LEFT + PLOT_W}
							y2={tick.y}
							stroke="#e2e8f0"
							stroke-width="1"
							stroke-dasharray={tick.y === PAD_TOP + PLOT_H ? undefined : '3 4'}
						/>
						<text
							x={PAD_LEFT - 8}
							y={tick.y + 3.5}
							text-anchor="end"
							class="fill-slate-500 text-[10px] font-medium"
						>
							{tick.kwLabel}
						</text>
						<text
							x={SVG_WIDTH - PAD_RIGHT + 8}
							y={tick.y + 3.5}
							text-anchor="start"
							class="fill-emerald-600/80 text-[10px] font-medium"
						>
							{tick.kwhLabel}
						</text>
					{/each}

					<!-- X-Achsen-Zeitstempel (Europe/Zurich) -->
					{#each xTicks as tick, idx (idx)}
						<line
							x1={tick.x}
							y1={PAD_TOP + PLOT_H}
							x2={tick.x}
							y2={PAD_TOP + PLOT_H + 5}
							stroke="#cbd5e1"
							stroke-width="1"
						/>
						<text
							x={tick.x}
							y={PAD_TOP + PLOT_H + 20}
							text-anchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
							class="fill-slate-500 text-[10px] font-medium"
						>
							{tick.label}
						</text>
					{/each}

					<!-- Solar-Fläche (Amber) -->
					{#if solarAreaPath}
						<path d={solarAreaPath} fill="url(#entraikSolarAreaGrad)" />
					{/if}

					<!-- Linien: Solar (Amber), Verbrauch Total (Blau), Batterie (Emerald gestrichelt) -->
					{#if solarLinePath}
						<path
							d={solarLinePath}
							fill="none"
							stroke="#f59e0b"
							stroke-width="2.4"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					{/if}

					{#if consumptionLinePath}
						<path
							d={consumptionLinePath}
							fill="none"
							stroke="#3b82f6"
							stroke-width="2.4"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					{/if}

					{#if batteryLinePath}
						<path
							d={batteryLinePath}
							fill="none"
							stroke="#10b981"
							stroke-width="2.2"
							stroke-dasharray="6 3"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					{/if}

					<!-- Einzelpunkte sichtbar machen, wenn wenige Buckets vorliegen -->
					{#if points.length <= 24}
						{#each points as pt (pt.bucket.bucketStart)}
							<circle cx={pt.x} cy={pt.solarY} r="3.2" fill="#f59e0b" stroke="#ffffff" stroke-width="1.2" />
							<circle cx={pt.x} cy={pt.consumptionY} r="3.2" fill="#3b82f6" stroke="#ffffff" stroke-width="1.2" />
							<circle cx={pt.x} cy={pt.batteryY} r="3.2" fill="#10b981" stroke="#ffffff" stroke-width="1.2" />
						{/each}
					{/if}

					<!-- Hover-Fadenkreuz & aktive Marker -->
					{#if activePoint}
						<line
							x1={activePoint.x}
							y1={PAD_TOP}
							x2={activePoint.x}
							y2={PAD_TOP + PLOT_H}
							stroke="#94a3b8"
							stroke-width="1.2"
							stroke-dasharray="3 3"
						/>
						<circle
							cx={activePoint.x}
							cy={activePoint.solarY}
							r="5"
							fill="#f59e0b"
							stroke="#ffffff"
							stroke-width="2"
						/>
						<circle
							cx={activePoint.x}
							cy={activePoint.consumptionY}
							r="5"
							fill="#3b82f6"
							stroke="#ffffff"
							stroke-width="2"
						/>
						<circle
							cx={activePoint.x}
							cy={activePoint.batteryY}
							r="5"
							fill="#10b981"
							stroke="#ffffff"
							stroke-width="2"
						/>
					{/if}
				</svg>

				<!-- Interaktiver Tooltip -->
				{#if activePoint}
					{@const leftPct = (activePoint.x / SVG_WIDTH) * 100}
					<div
						class="pointer-events-none absolute top-3 z-10 w-60 rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur-xs"
						style={tooltipOnLeft
							? `right: ${Math.max(4, 100 - leftPct + 2)}%;`
							: `left: ${Math.min(72, Math.max(4, leftPct + 2))}%;`}
					>
						<p class="font-bold text-slate-900">
							{formatZurichBucketRange(activePoint.bucket.bucketStart, selectedRange === '7d')}
						</p>
						<div class="mt-2 space-y-1.5">
							<div class="flex items-center justify-between gap-2">
								<span class="inline-flex items-center gap-1.5 text-slate-600">
									<span class="h-2 w-2 rounded-full bg-amber-500"></span>
									Solarertrag (Ø)
								</span>
								<span class="font-semibold text-slate-900">
									{activePoint.bucket.solarKwAvg.toFixed(2)} kW
								</span>
							</div>
							<div class="flex items-center justify-between gap-2">
								<span class="inline-flex items-center gap-1.5 text-slate-600">
									<span class="h-2 w-2 rounded-full bg-blue-500"></span>
									Verbrauch Total (Ø)
								</span>
								<span class="font-semibold text-slate-900">
									{activePoint.bucket.consumptionTotalKwAvg.toFixed(2)} kW
								</span>
							</div>
							<div class="flex items-center justify-between gap-2">
								<span class="inline-flex items-center gap-1.5 text-slate-600">
									<span class="h-2 w-2 rounded-full bg-emerald-500"></span>
									Batteriespeicher
								</span>
								<span class="font-semibold text-slate-900">
									{activePoint.bucket.batteryKwhLast.toFixed(2)} kWh
								</span>
							</div>
							{#if typeof activePoint.bucket.evChargerKwAvg === 'number' && activePoint.bucket.evChargerKwAvg > 0}
								<div class="flex items-center justify-between gap-2 text-[11px] text-slate-500">
									<span>davon Wallbox (Ø)</span>
									<span>{activePoint.bucket.evChargerKwAvg.toFixed(1)} kW</span>
								</div>
							{/if}
						</div>
						<div
							class="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px] text-slate-500"
						>
							<span>Messpunkte im Intervall</span>
							<span class="font-semibold text-slate-700">{activePoint.bucket.sampleCount}</span>
						</div>
					</div>
				{/if}
			</div>
		{/if}
	</div>

	<!-- Legende & Refresh-Hinweis -->
	<div
		class="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500"
	>
		<div class="flex flex-wrap items-center gap-5">
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2 w-2 rounded-full bg-amber-500"></span>
				Solarertrag (kW · links)
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2 w-2 rounded-full bg-blue-500"></span>
				Verbrauch Total (kW · links)
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-emerald-500"></span>
				Batteriespeicher (kWh · rechts)
			</span>
		</div>
		<span class="text-[11px] text-slate-400">
			Auto-Refresh alle 60 s · Rollover zur 5-Min-Grenze
		</span>
	</div>
</section>
