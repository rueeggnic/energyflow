<script lang="ts">
	import type { ConsumerDefinition } from '#lib/energy/types.ts';

	interface Props {
		consumer: ConsumerDefinition;
		active: boolean;
		onToggle: () => void;
		scheduleHint?: string;
		// Kochen: zwei getrennte On/Off-Schalter für Mittag & Abend
		cookingLunch?: boolean;
		cookingDinner?: boolean;
		onToggleCookingLunch?: () => void;
		onToggleCookingDinner?: () => void;
		// E-Auto: Ladeleistung + 24h-Zeitspanne
		sliderValue?: number;
		sliderMin?: number;
		sliderMax?: number;
		sliderStep?: number;
		onSliderChange?: (value: number) => void;
		evStartHour?: number;
		evEndHour?: number;
		onEvWindowChange?: (startHour: number, endHour: number) => void;
	}

	let {
		consumer,
		active,
		onToggle,
		scheduleHint,
		cookingLunch = false,
		cookingDinner = false,
		onToggleCookingLunch,
		onToggleCookingDinner,
		sliderValue,
		sliderMin = 0,
		sliderMax = 11,
		sliderStep = 1,
		onSliderChange,
		evStartHour = 18,
		evEndHour = 21,
		onEvWindowChange
	}: Props = $props();

	let isSplitCooking = $derived(
		consumer.key === 'cooking' &&
			typeof onToggleCookingLunch === 'function' &&
			typeof onToggleCookingDinner === 'function'
	);
	let hasSlider = $derived(typeof onSliderChange === 'function' && typeof sliderValue === 'number');
	let hasEvWindow = $derived(typeof onEvWindowChange === 'function');
	let displayPowerKw = $derived(hasSlider ? (sliderValue ?? 0) : consumer.powerKw);
	let sliderPct = $derived(
		hasSlider && sliderMax > sliderMin
			? (((sliderValue ?? 0) - sliderMin) / (sliderMax - sliderMin)) * 100
			: 0
	);

	let evStartPct = $derived((Math.min(23, Math.max(0, evStartHour)) / 24) * 100);
	let evEndPct = $derived((Math.min(24, Math.max(1, evEndHour)) / 24) * 100);

	let inactiveIconColor = $derived(
		consumer.key === 'light' || consumer.key === 'washingMachine'
			? 'bg-blue-50/70 text-blue-500'
			: 'bg-slate-100/90 text-slate-600'
	);

	function handleSliderInput(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		onSliderChange?.(Number(target.value));
	}

	function handleEvStartInput(event: Event) {
		const raw = Math.round(Number((event.currentTarget as HTMLInputElement).value));
		if (!Number.isFinite(raw)) return;
		const clampedStart = Math.min(23, Math.max(0, raw));
		const nextEnd = clampedStart >= evEndHour ? Math.min(24, clampedStart + 1) : evEndHour;
		const finalStart = Math.min(clampedStart, nextEnd - 1);
		onEvWindowChange?.(finalStart, nextEnd);
	}

	function handleEvEndInput(event: Event) {
		const raw = Math.round(Number((event.currentTarget as HTMLInputElement).value));
		if (!Number.isFinite(raw)) return;
		const clampedEnd = Math.min(24, Math.max(1, raw));
		const nextStart = clampedEnd <= evStartHour ? Math.max(0, clampedEnd - 1) : evStartHour;
		const finalEnd = Math.max(clampedEnd, nextStart + 1);
		onEvWindowChange?.(nextStart, finalEnd);
	}

	function padHour(h: number): string {
		return `${String(Math.round(h)).padStart(2, '0')}:00`;
	}
</script>

{#snippet consumerIcon()}
	<div
		class="flex h-8 w-8 items-center justify-center rounded-lg transition-colors {active
			? 'bg-emerald-100 text-emerald-700'
			: inactiveIconColor}"
		aria-hidden="true"
	>
		{#if consumer.key === 'light'}
			<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M9 18h6m-5 3h4M12 3a6 6 0 0 0-3.5 10.87c.63.46 1 1.19 1 1.97V16h5v-.16c0-.78.37-1.51 1-1.97A6 6 0 0 0 12 3Z"
				/>
			</svg>
		{:else if consumer.key === 'cooking'}
			<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<rect x="4" y="6" width="16" height="14" rx="2" />
				<circle cx="9" cy="11" r="1.5" />
				<circle cx="15" cy="11" r="1.5" />
				<path stroke-linecap="round" d="M8 16h8" />
			</svg>
		{:else if consumer.key === 'washingMachine'}
			<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<rect x="4" y="3" width="16" height="18" rx="2" />
				<circle cx="12" cy="13.5" r="4" />
				<path stroke-linecap="round" d="M8 6.5h2m4 0h2" />
			</svg>
		{:else}
			<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M5 13 6.5 8A2 2 0 0 1 8.4 6.5h7.2a2 2 0 0 1 1.9 1.5L19 13m-14 0h14m-14 0v4a1 1 0 0 0 1 1h1.5a1 1 0 0 0 1-1v-1h7v1a1 1 0 0 0 1 1H18a1 1 0 0 0 1-1v-4"
				/>
			</svg>
		{/if}
	</div>
{/snippet}

{#snippet cardHeaderAndValue()}
	<div class="flex w-full items-start justify-between gap-2">
		{@render consumerIcon()}

		<span
			class="rounded-md px-3 py-1 text-[11px] font-semibold tracking-wide transition-colors {active
				? 'bg-emerald-600 text-white'
				: 'bg-[#d92d3a] text-white'}"
		>
			{active ? 'On' : 'Off'}
		</span>
	</div>

	<div class="mt-4">
		<p class="text-sm font-semibold text-slate-800">{consumer.label}</p>
		<p
			class="mt-0.5 text-xl font-bold tracking-tight {active
				? 'text-slate-900'
				: consumer.key === 'light' || consumer.key === 'washingMachine'
					? 'text-slate-800'
					: 'text-slate-500'}"
		>
			{displayPowerKw.toFixed(1)} kW
		</p>
		{#if scheduleHint}
			<p class="mt-1 text-[11px] text-slate-400">{scheduleHint}</p>
		{/if}
	</div>
{/snippet}

{#if isSplitCooking}
	<div
		class="group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all {active
			? 'border-emerald-300 bg-emerald-50/40 shadow-sm ring-1 ring-emerald-200'
			: 'border-slate-200/80 bg-white shadow-xs hover:border-slate-300 hover:shadow-sm'}"
	>
		<div>
			<div class="flex w-full items-start justify-between gap-2">
				{@render consumerIcon()}
				<span class="text-xs font-bold text-slate-500">{consumer.powerKw.toFixed(1)} kW</span>
			</div>

			<div class="mt-3">
				<p class="text-sm font-semibold text-slate-800">Wird gekocht?</p>
				<p class="mt-0.5 text-[11px] text-slate-400">Mittag &amp; Abend wählen</p>
			</div>
		</div>

		<div class="mt-3 space-y-2 border-t border-slate-200/70 pt-2.5">
			<button
				type="button"
				onclick={onToggleCookingLunch}
				aria-pressed={cookingLunch}
				class="flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none {cookingLunch
					? 'border-emerald-300 bg-emerald-50/80 text-slate-900'
					: 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100/80'}"
			>
				<div>
					<span class="font-semibold">Mittag</span>
					<span class="block text-[10px] text-slate-400">12:00–12:45</span>
				</div>
				<span
					class="rounded-md px-2 py-0.5 text-[10px] font-semibold {cookingLunch
						? 'bg-emerald-600 text-white'
						: 'bg-[#d92d3a] text-white'}"
				>
					{cookingLunch ? 'On' : 'Off'}
				</span>
			</button>

			<button
				type="button"
				onclick={onToggleCookingDinner}
				aria-pressed={cookingDinner}
				class="flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none {cookingDinner
					? 'border-emerald-300 bg-emerald-50/80 text-slate-900'
					: 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100/80'}"
			>
				<div>
					<span class="font-semibold">Abend</span>
					<span class="block text-[10px] text-slate-400">18:00–19:00</span>
				</div>
				<span
					class="rounded-md px-2 py-0.5 text-[10px] font-semibold {cookingDinner
						? 'bg-emerald-600 text-white'
						: 'bg-[#d92d3a] text-white'}"
				>
					{cookingDinner ? 'On' : 'Off'}
				</span>
			</button>
		</div>
	</div>
{:else if hasSlider}
	<div
		class="group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all {active
			? 'border-emerald-300 bg-emerald-50/40 shadow-sm ring-1 ring-emerald-200'
			: 'border-slate-200/80 bg-white shadow-xs hover:border-slate-300 hover:shadow-sm'}"
	>
		<button
			type="button"
			onclick={onToggle}
			aria-pressed={active}
			class="w-full text-left focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none"
		>
			{@render cardHeaderAndValue()}
		</button>

		<div class="mt-3 space-y-3 border-t border-slate-200/70 pt-2.5">
			<div>
				<div class="flex items-center justify-between text-[10px] font-medium text-slate-500">
					<label for="slider-ev-charging">Ladeleistung</label>
					<span class="font-semibold text-slate-700">{displayPowerKw} kW</span>
				</div>
				<input
					id="slider-ev-charging"
					type="range"
					min={sliderMin}
					max={sliderMax}
					step={sliderStep}
					value={sliderValue}
					oninput={handleSliderInput}
					style="--slider-color: #2563eb; --slider-pct: {sliderPct}%;"
					class="energy-slider mt-1"
				/>
				<div class="mt-0.5 flex justify-between text-[10px] font-medium text-slate-400">
					<span>{sliderMin} kW</span>
					<span>{sliderMax} kW</span>
				</div>
			</div>

			{#if hasEvWindow}
				<div>
					<div class="flex items-center justify-between text-[10px] font-medium text-slate-500">
						<span>Ladezeitspanne</span>
						<span class="font-semibold text-blue-700">
							{padHour(evStartHour)}–{padHour(evEndHour)}
						</span>
					</div>

					<div class="relative mt-2 h-5">
						<div
							class="pointer-events-none absolute top-1/2 right-0 left-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200"
						></div>
						<div
							class="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-blue-600"
							style="left: {evStartPct}%; right: {100 - evEndPct}%;"
						></div>
						<input
							type="range"
							min="0"
							max="23"
							step="1"
							value={evStartHour}
							oninput={handleEvStartInput}
							aria-label="Ladezeit Startstunde"
							class="dual-range-input"
							style="z-index: {evStartHour >= 22 ? 4 : 2};"
						/>
						<input
							type="range"
							min="1"
							max="24"
							step="1"
							value={evEndHour}
							oninput={handleEvEndInput}
							aria-label="Ladezeit Endstunde"
							class="dual-range-input"
							style="z-index: 3;"
						/>
					</div>

					<div class="flex justify-between text-[10px] font-medium text-slate-400">
						<span>00h</span>
						<span>12h</span>
						<span>24h</span>
					</div>
				</div>
			{/if}
		</div>
	</div>
{:else}
	<button
		type="button"
		onclick={onToggle}
		aria-pressed={active}
		class="group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all {active
			? 'border-emerald-300 bg-emerald-50/40 shadow-sm ring-1 ring-emerald-200'
			: 'border-slate-200/80 bg-white shadow-xs hover:border-slate-300 hover:shadow-sm'}"
	>
		{@render cardHeaderAndValue()}
	</button>
{/if}
