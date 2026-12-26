<script lang="ts">
	import {
		WEATHER_DAY_OPTIONS,
		getSeasonalSunnyPeakKw,
		getWeatherDayDefinition,
		simulateAllSeasons,
		type SeasonKey,
		type SeasonalChartPoint,
		type SeasonalDaySimulation,
		type WeatherDayType
	} from '#lib/energy/seasonalSimulation.ts';
	import type { EnergySystemConfig } from '#lib/energy/types.ts';

	interface Props {
		config: EnergySystemConfig;
		latitude?: number;
		location?: string;
		simulations?: SeasonalDaySimulation[];
		selectedSeason?: SeasonKey;
		onSelectSeason?: (season: SeasonKey) => void;
		selectedWeatherDay?: WeatherDayType;
		onSelectWeatherDay?: (weatherDay: WeatherDayType) => void;
		liveHour?: number;
	}

	let {
		config,
		latitude = 47.3769,
		location = 'Zürich, Schweiz',
		simulations,
		selectedSeason,
		onSelectSeason,
		selectedWeatherDay,
		onSelectWeatherDay,
		liveHour
	}: Props = $props();

	const SVG_WIDTH = 460;
	const SVG_HEIGHT = 230;
	const PAD_LEFT = 40;
	const PAD_RIGHT = 40;
	const PAD_TOP = 18;
	const PAD_BOTTOM = 30;
	const PLOT_W = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
	const PLOT_H = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

	const Y_TICK_STEPS = [0, 0.25, 0.5, 0.75, 1] as const;
	const X_TICK_HOURS = [0, 6, 12, 18, 24] as const;

	let hoveredIndices = $state<Record<SeasonKey, number | null>>({
		winter: null,
		spring: null,
		summer: null,
		autumn: null
	});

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

	let localWeatherDay = $state<WeatherDayType>('sunny');
	let activeWeatherDay = $derived<WeatherDayType>(selectedWeatherDay ?? localWeatherDay);
	let weatherDayMeta = $derived(getWeatherDayDefinition(activeWeatherDay));

	function handleSelectWeatherDay(next: WeatherDayType) {
		if (onSelectWeatherDay) {
			onSelectWeatherDay(next);
		} else {
			localWeatherDay = next;
		}
	}

	let seasonalSimulations = $derived(
		simulations ?? simulateAllSeasons(config, latitude, activeWeatherDay)
	);
	let liveX = $derived(
		typeof liveHour === 'number' && Number.isFinite(liveHour) ? xForHour(liveHour) : null
	);

	// Einheitliche Y-Achsen-Skalierung über alle 4 Saisons & fest am sonnigen Peak-Maximum verankert
	let sharedAxes = $derived.by(() => {
		let maxKwRaw = getSeasonalSunnyPeakKw(config.pvKwp, latitude);
		let maxKwhRaw = Math.max(0, config.batteryCapacityKwh);

		for (const sim of seasonalSimulations) {
			for (const pt of sim.points) {
				if (pt.solarKw > maxKwRaw) maxKwRaw = pt.solarKw;
				if (pt.consumptionTotalKw > maxKwRaw) maxKwRaw = pt.consumptionTotalKw;
				if (pt.batteryKwh > maxKwhRaw) maxKwhRaw = pt.batteryKwh;
			}
		}

		return {
			maxKw: niceAxisMax(maxKwRaw * 1.12, 4),
			maxKwh: niceAxisMax(maxKwhRaw * 1.1, 10)
		};
	});

	let yTicks = $derived(
		Y_TICK_STEPS.map((ratio) => ({
			y: PAD_TOP + PLOT_H - ratio * PLOT_H,
			kwLabel: (sharedAxes.maxKw * ratio).toFixed(sharedAxes.maxKw < 5 ? 1 : 0),
			kwhLabel: (sharedAxes.maxKwh * ratio).toFixed(0)
		}))
	);

	let xTicks = X_TICK_HOURS.map((hour) => ({
		hour,
		x: PAD_LEFT + (hour / 24) * PLOT_W,
		label: `${String(hour).padStart(2, '0')}:00`
	}));

	interface PlottedPoint {
		index: number;
		point: SeasonalChartPoint;
		x: number;
		solarY: number;
		consumptionY: number;
		batteryY: number;
	}

	function xForHour(hour: number): number {
		const ratio = Math.min(1, Math.max(0, hour / 24));
		return PAD_LEFT + ratio * PLOT_W;
	}

	function yForKw(kw: number): number {
		const ratio = Math.min(1, Math.max(0, kw / sharedAxes.maxKw));
		return PAD_TOP + PLOT_H - ratio * PLOT_H;
	}

	function yForKwh(kwh: number): number {
		const ratio = Math.min(1, Math.max(0, kwh / sharedAxes.maxKwh));
		return PAD_TOP + PLOT_H - ratio * PLOT_H;
	}

	function buildLinePath(pts: PlottedPoint[], getY: (p: PlottedPoint) => number): string {
		if (pts.length === 0) return '';
		return pts
			.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${getY(pt).toFixed(1)}`)
			.join(' ');
	}

	function buildAreaPath(pts: PlottedPoint[], getY: (p: PlottedPoint) => number): string {
		if (pts.length < 2) return '';
		const baseY = (PAD_TOP + PLOT_H).toFixed(1);
		const first = pts[0];
		const last = pts[pts.length - 1];
		const line = pts.map((pt) => `L${pt.x.toFixed(1)},${getY(pt).toFixed(1)}`).join(' ');
		return `M${first.x.toFixed(1)},${baseY} ${line} L${last.x.toFixed(1)},${baseY} Z`;
	}

	let chartCards = $derived(
		seasonalSimulations.map((sim) => {
			const plotted: PlottedPoint[] = sim.points.map((point, index) => ({
				index,
				point,
				x: xForHour(point.hour),
				solarY: yForKw(point.solarKw),
				consumptionY: yForKw(point.consumptionTotalKw),
				batteryY: yForKwh(point.batteryKwh)
			}));

			return {
				sim,
				plotted,
				solarAreaPath: buildAreaPath(plotted, (p) => p.solarY),
				solarLinePath: buildLinePath(plotted, (p) => p.solarY),
				consumptionLinePath: buildLinePath(plotted, (p) => p.consumptionY),
				batteryLinePath: buildLinePath(plotted, (p) => p.batteryY)
			};
		})
	);

	function handlePointerMove(seasonKey: SeasonKey, plotted: PlottedPoint[], event: PointerEvent) {
		if (plotted.length === 0) {
			hoveredIndices[seasonKey] = null;
			return;
		}
		const svg = event.currentTarget as SVGSVGElement;
		const rect = svg.getBoundingClientRect();
		if (rect.width <= 0) return;

		const svgX = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
		if (svgX < PAD_LEFT - 10 || svgX > PAD_LEFT + PLOT_W + 10) {
			hoveredIndices[seasonKey] = null;
			return;
		}

		let nearestIdx = 0;
		let minDist = Number.POSITIVE_INFINITY;
		for (let i = 0; i < plotted.length; i++) {
			const dist = Math.abs(plotted[i].x - svgX);
			if (dist < minDist) {
				minDist = dist;
				nearestIdx = i;
			}
		}
		hoveredIndices[seasonKey] = nearestIdx;
	}

	function handlePointerLeave(seasonKey: SeasonKey) {
		hoveredIndices[seasonKey] = null;
	}

	function seasonBadgeStyle(key: SeasonKey): string {
		switch (key) {
			case 'winter':
				return 'bg-sky-50 text-sky-700';
			case 'spring':
				return 'bg-emerald-50 text-emerald-700';
			case 'summer':
				return 'bg-amber-50 text-amber-700';
			case 'autumn':
				return 'bg-orange-50 text-orange-700';
		}
	}
</script>

<div class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
	<!-- Kopfbereich innerhalb der Card -->
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h3 class="text-[15px] font-semibold tracking-tight text-slate-800">
				Tagesverlauf nach Jahreszeit
			</h3>
			<p class="mt-0.5 text-xs text-slate-500">
				{weatherDayMeta.shortLabel} ({weatherDayMeta.description}) · {location}
			</p>
		</div>

		<!-- Wetter-Tagestyp Umschalter -->
		<div
			class="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5"
			role="group"
			aria-label="Wetter-Tagestyp für Simulation wählen"
		>
			{#each WEATHER_DAY_OPTIONS as option (option.key)}
				{@const isSelected = activeWeatherDay === option.key}
				<button
					type="button"
					onclick={() => handleSelectWeatherDay(option.key)}
					aria-pressed={isSelected}
					title={option.description}
					class="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors {isSelected
						? 'bg-white text-slate-900 shadow-xs'
						: 'text-slate-500 hover:text-slate-800'}"
				>
					{#if option.key === 'sunny'}
						<svg
							class="h-3.5 w-3.5 {isSelected ? 'text-amber-500' : 'text-slate-400'}"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true"
						>
							<circle cx="12" cy="12" r="4" />
							<path
								stroke-linecap="round"
								d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"
							/>
						</svg>
					{:else if option.key === 'partly_cloudy'}
						<svg
							class="h-3.5 w-3.5 {isSelected ? 'text-amber-500' : 'text-slate-400'}"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M12 3v1.5M5.6 5.6l1.1 1.1M18.4 5.6l-1.1 1.1M8.5 11.5a3.5 3.5 0 0 1 6.6-1.5"
							/>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M7 19h10a3.5 3.5 0 0 0 .5-6.96A4.5 4.5 0 0 0 8.8 11 3.5 3.5 0 0 0 7 19Z"
							/>
						</svg>
					{:else}
						<svg
							class="h-3.5 w-3.5 {isSelected ? 'text-slate-600' : 'text-slate-400'}"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M6.5 19h11a4 4 0 0 0 .8-7.92A5.5 5.5 0 0 0 7.6 9.5 4 4 0 0 0 6.5 19Z"
							/>
						</svg>
					{/if}
					<span>{option.label}</span>
				</button>
			{/each}
		</div>
	</div>

	<!-- Responsives 2x2-Raster (Desktop/Tablet: 2 Spalten, Mobile: 1 Spalte untereinander) -->
	<div class="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
		{#each chartCards as card (card.sim.season.key)}
			{@const season = card.sim.season}
			{@const totals = card.sim.totals}
			{@const hoverIdx = hoveredIndices[season.key]}
			{@const activePoint =
				hoverIdx !== null && hoverIdx >= 0 && hoverIdx < card.plotted.length
					? card.plotted[hoverIdx]
					: null}
			{@const tooltipOnLeft = activePoint ? activePoint.x > PAD_LEFT + PLOT_W * 0.56 : false}

			{@const isSelectedSeason = selectedSeason === season.key}

			<article
				class="flex flex-col rounded-2xl border p-3.5 transition-colors sm:p-4 {isSelectedSeason
					? 'border-emerald-300 bg-emerald-50/25 ring-1 ring-emerald-200'
					: 'border-slate-200/80 bg-[#f7f9fb]'}"
			>
				<!-- Saison-Titel & Autarkie-Badge -->
				<div class="flex items-start justify-between gap-2">
					<div class="flex items-center gap-2">
						<div
							class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg {seasonBadgeStyle(
								season.key
							)}"
							aria-hidden="true"
						>
							{#if season.key === 'winter'}
								<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
									<path
										stroke-linecap="round"
										d="M12 2v20M4.93 7l14.14 10M19.07 7 4.93 17"
									/>
								</svg>
							{:else if season.key === 'spring'}
								<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="M12 21V9m0 0c0-4 3.5-6 7-6 0 3.5-2 7-7 6Zm0 0C12 5 8.5 3 5 3c0 3.5 2 7 7 6Z"
									/>
								</svg>
							{:else if season.key === 'summer'}
								<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
									<circle cx="12" cy="12" r="4" />
									<path
										stroke-linecap="round"
										d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"
									/>
								</svg>
							{:else}
								<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="M5 21c2-6 7-11 15-15-1 8-6 13-12 13-1.5 0-2.5-.3-3-1Z"
									/>
								</svg>
							{/if}
						</div>

						<div>
							<div class="flex flex-wrap items-center gap-1.5">
								{#if onSelectSeason}
									<button
										type="button"
										onclick={() => onSelectSeason(season.key)}
										class="text-left text-sm font-bold text-slate-900 transition-colors hover:text-emerald-700"
									>
										{season.label}
									</button>
								{:else}
									<h3 class="text-sm font-bold text-slate-900">{season.label}</h3>
								{/if}
								{#if isSelectedSeason}
									<span
										class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800"
									>
										Im Cockpit
									</span>
								{/if}
							</div>
							<p class="text-[11px] text-slate-500">{season.subtitle}</p>
						</div>
					</div>

					<span
						class="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-2xs ring-1 ring-slate-200/80"
					>
						Autarkie <strong class="text-emerald-700">{totals.autarkyPercent}%</strong>
					</span>
				</div>

				<!-- Kompakte Tages-KPIs -->
				<div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
					<div class="rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-slate-200/60">
						<p class="text-[10px] font-medium text-slate-500">Solar / Tag</p>
						<p class="text-xs font-bold text-amber-600">{totals.solarKwh.toFixed(1)} kWh</p>
					</div>
					<div class="rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-slate-200/60">
						<p class="text-[10px] font-medium text-slate-500">Verbrauch / Tag</p>
						<p class="text-xs font-bold text-blue-600">{totals.consumptionKwh.toFixed(1)} kWh</p>
					</div>
					<div class="rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-slate-200/60">
						<p class="text-[10px] font-medium text-slate-500">Netzbezug</p>
						<p class="text-xs font-bold text-rose-600">{totals.gridImportKwh.toFixed(1)} kWh</p>
					</div>
					<div class="rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-slate-200/60">
						<p class="text-[10px] font-medium text-slate-500">Netzeinspeisung</p>
						<p class="text-xs font-bold text-emerald-600">{totals.gridExportKwh.toFixed(1)} kWh</p>
					</div>
				</div>

				<!-- 24h SVG-Diagramm -->
				<div class="relative mt-3 rounded-xl bg-white p-2 ring-1 ring-slate-200/60">
					<svg
						viewBox="0 0 {SVG_WIDTH} {SVG_HEIGHT}"
						class="h-auto w-full select-none overflow-visible"
						role="img"
						aria-label="24-Stunden-Energieverlauf im {season.label}"
						onpointermove={(e) => handlePointerMove(season.key, card.plotted, e)}
						onpointerleave={() => handlePointerLeave(season.key)}
					>
						<defs>
							<linearGradient
								id="entraikSeasonSolarGrad-{season.key}"
								x1="0"
								y1="0"
								x2="0"
								y2="1"
							>
								<stop offset="0%" stop-color="#f59e0b" stop-opacity="0.22" />
								<stop offset="100%" stop-color="#f59e0b" stop-opacity="0.01" />
							</linearGradient>
						</defs>

						<!-- Achsentitel -->
						<text
							x={PAD_LEFT - 6}
							y={11}
							text-anchor="end"
							class="fill-slate-400 text-[9px] font-semibold"
						>
							kW
						</text>
						<text
							x={SVG_WIDTH - PAD_RIGHT + 6}
							y={11}
							text-anchor="start"
							class="fill-emerald-600 text-[9px] font-semibold"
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
								x={PAD_LEFT - 6}
								y={tick.y + 3}
								text-anchor="end"
								class="fill-slate-500 text-[9px] font-medium"
							>
								{tick.kwLabel}
							</text>
							<text
								x={SVG_WIDTH - PAD_RIGHT + 6}
								y={tick.y + 3}
								text-anchor="start"
								class="fill-emerald-600/80 text-[9px] font-medium"
							>
								{tick.kwhLabel}
							</text>
						{/each}

						<!-- X-Achse: 00:00 bis 24:00 -->
						{#each xTicks as tick, idx (tick.hour)}
							<line
								x1={tick.x}
								y1={PAD_TOP + PLOT_H}
								x2={tick.x}
								y2={PAD_TOP + PLOT_H + 4}
								stroke="#cbd5e1"
								stroke-width="1"
							/>
							<text
								x={tick.x}
								y={PAD_TOP + PLOT_H + 17}
								text-anchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
								class="fill-slate-500 text-[9px] font-medium"
							>
								{tick.label}
							</text>
						{/each}

						<!-- Solar-Fläche (Amber) -->
						{#if card.solarAreaPath}
							<path d={card.solarAreaPath} fill="url(#entraikSeasonSolarGrad-{season.key})" />
						{/if}

						<!-- Solar-Linie (Amber) -->
						{#if card.solarLinePath}
							<path
								d={card.solarLinePath}
								fill="none"
								stroke="#f59e0b"
								stroke-width="2.2"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						{/if}

						<!-- Verbrauch-Total-Linie (Blau) -->
						{#if card.consumptionLinePath}
							<path
								d={card.consumptionLinePath}
								fill="none"
								stroke="#3b82f6"
								stroke-width="2.2"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						{/if}

						<!-- Batteriespeicher-Linie (Emerald gestrichelt) -->
						{#if card.batteryLinePath}
							<path
								d={card.batteryLinePath}
								fill="none"
								stroke="#10b981"
								stroke-width="2"
								stroke-dasharray="5 3"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						{/if}

						<!-- Live-Uhrzeit-Markierung ("Jetzt") -->
						{#if liveX !== null}
							<line
								x1={liveX}
								y1={PAD_TOP}
								x2={liveX}
								y2={PAD_TOP + PLOT_H}
								stroke={isSelectedSeason ? '#059669' : '#94a3b8'}
								stroke-width={isSelectedSeason ? '1.6' : '1.1'}
								stroke-dasharray="2 2"
								opacity={isSelectedSeason ? '0.9' : '0.55'}
							/>
							{#if isSelectedSeason}
								<circle cx={liveX} cy={PAD_TOP} r="3" fill="#059669" />
							{/if}
						{/if}

						<!-- Hover-Fadenkreuz & Marker -->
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
								r="4.2"
								fill="#f59e0b"
								stroke="#ffffff"
								stroke-width="1.8"
							/>
							<circle
								cx={activePoint.x}
								cy={activePoint.consumptionY}
								r="4.2"
								fill="#3b82f6"
								stroke="#ffffff"
								stroke-width="1.8"
							/>
							<circle
								cx={activePoint.x}
								cy={activePoint.batteryY}
								r="4.2"
								fill="#10b981"
								stroke="#ffffff"
								stroke-width="1.8"
							/>
						{/if}
					</svg>

					<!-- Interaktiver Tooltip -->
					{#if activePoint}
						{@const leftPct = (activePoint.x / SVG_WIDTH) * 100}
						<div
							class="pointer-events-none absolute top-2 z-10 w-48 rounded-xl border border-slate-200 bg-white/95 p-2.5 text-[11px] shadow-lg backdrop-blur-xs"
							style={tooltipOnLeft
								? `right: ${Math.max(4, 100 - leftPct + 3)}%;`
								: `left: ${Math.min(54, Math.max(4, leftPct + 3))}%;`}
						>
							<p class="font-bold text-slate-900">
								{season.label} · {activePoint.point.label} Uhr
								<span class="font-medium text-slate-500">· {weatherDayMeta.label}</span>
							</p>
							<div class="mt-1.5 space-y-1">
								<div class="flex items-center justify-between gap-2">
									<span class="inline-flex items-center gap-1.5 text-slate-600">
										<span class="h-2 w-2 rounded-full bg-amber-500"></span>
										Solar
									</span>
									<span class="font-semibold text-slate-900">
										{activePoint.point.solarKw.toFixed(2)} kW
									</span>
								</div>
								<div class="flex items-center justify-between gap-2">
									<span class="inline-flex items-center gap-1.5 text-slate-600">
										<span class="h-2 w-2 rounded-full bg-blue-500"></span>
										Verbrauch Total
									</span>
									<span class="font-semibold text-slate-900">
										{activePoint.point.consumptionTotalKw.toFixed(2)} kW
									</span>
								</div>
								<div class="flex items-center justify-between gap-2">
									<span class="inline-flex items-center gap-1.5 text-slate-600">
										<span class="h-2 w-2 rounded-full bg-emerald-500"></span>
										Batteriespeicher
									</span>
									<span class="font-semibold text-slate-900">
										{activePoint.point.batteryKwh.toFixed(2)} kWh
										{#if config.batteryCapacityKwh > 0}
											<span class="font-normal text-slate-500">
												({Math.round((activePoint.point.batteryKwh / config.batteryCapacityKwh) * 100)}%)
											</span>
										{/if}
									</span>
								</div>
								{#if activePoint.point.evChargerKw > 0}
									<div class="flex items-center justify-between gap-2 text-[10px] text-slate-500">
										<span>davon E-Auto</span>
										<span>{activePoint.point.evChargerKw.toFixed(1)} kW</span>
									</div>
								{/if}
								<div
									class="mt-1 flex items-center justify-between gap-2 border-t border-slate-100 pt-1"
								>
									{#if activePoint.point.gridKw > 0.01}
										<span class="text-slate-600">Netzeinspeisung</span>
										<span class="font-semibold text-emerald-700">
											+{activePoint.point.gridKw.toFixed(2)} kW
										</span>
									{:else if activePoint.point.gridKw < -0.01}
										<span class="text-slate-600">Netzbezug</span>
										<span class="font-semibold text-rose-600">
											{Math.abs(activePoint.point.gridKw).toFixed(2)} kW
										</span>
									{:else}
										<span class="text-slate-600">Stromnetz</span>
										<span class="font-semibold text-slate-700">0.00 kW</span>
									{/if}
								</div>
							</div>
						</div>
					{/if}
				</div>
			</article>
		{/each}
	</div>

	<!-- Gemeinsame Legende -->
	<div
		class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500"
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
			Einheitliche Skala über alle 4 Jahreszeiten · 15-Min-Raster
		</span>
	</div>
</div>
