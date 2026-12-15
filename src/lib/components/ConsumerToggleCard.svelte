<script lang="ts">
	import type { ConsumerDefinition } from '#lib/energy/types.ts';

	interface Props {
		consumer: ConsumerDefinition;
		active: boolean;
		onToggle: () => void;
		sliderValue?: number;
		sliderMin?: number;
		sliderMax?: number;
		sliderStep?: number;
		onSliderChange?: (value: number) => void;
	}

	let {
		consumer,
		active,
		onToggle,
		sliderValue,
		sliderMin = 0,
		sliderMax = 11,
		sliderStep = 1,
		onSliderChange
	}: Props = $props();

	let hasSlider = $derived(typeof onSliderChange === 'function' && typeof sliderValue === 'number');
	let displayPowerKw = $derived(hasSlider ? (sliderValue ?? 0) : consumer.powerKw);
	let sliderPct = $derived(
		hasSlider && sliderMax > sliderMin
			? (((sliderValue ?? 0) - sliderMin) / (sliderMax - sliderMin)) * 100
			: 0
	);

	let inactiveIconColor = $derived(
		consumer.key === 'light' || consumer.key === 'washingMachine'
			? 'bg-blue-50/70 text-blue-500'
			: 'bg-slate-100/90 text-slate-600'
	);

	function handleSliderInput(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		onSliderChange?.(Number(target.value));
	}
</script>

{#snippet cardHeaderAndValue()}
	<div class="flex w-full items-start justify-between gap-2">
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

		<span
			class="rounded-md px-3 py-1 text-[11px] font-semibold tracking-wide transition-colors {active
				? 'bg-emerald-600 text-white'
				: 'bg-[#d92d3a] text-white'}"
		>
			{active ? 'On' : 'Off'}
		</span>
	</div>

	<div class="mt-4">
		<p class="text-xs font-medium text-slate-700">{consumer.label}</p>
		<p
			class="mt-0.5 text-xl font-bold tracking-tight {active
				? 'text-slate-900'
				: consumer.key === 'light' || consumer.key === 'washingMachine'
					? 'text-slate-800'
					: 'text-slate-500'}"
		>
			{displayPowerKw.toFixed(1)} kW
		</p>
	</div>
{/snippet}

{#if hasSlider}
	<div
		class="group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all {active
			? 'border-emerald-300 bg-emerald-50/40 shadow-sm ring-1 ring-emerald-200'
			: 'border-slate-200/80 bg-white shadow-2xs hover:border-slate-300 hover:shadow-xs'}"
	>
		<button
			type="button"
			onclick={onToggle}
			aria-pressed={active}
			class="w-full text-left focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none"
		>
			{@render cardHeaderAndValue()}
		</button>

		<div class="mt-3 border-t border-slate-200/70 pt-2.5">
			<label for="slider-ev-charging" class="sr-only">
				E-Auto Ladeleistung in kW ({sliderMin} bis {sliderMax} kW)
			</label>
			<input
				id="slider-ev-charging"
				type="range"
				min={sliderMin}
				max={sliderMax}
				step={sliderStep}
				value={sliderValue}
				oninput={handleSliderInput}
				style="--slider-color: #2563eb; --slider-pct: {sliderPct}%;"
				class="energy-slider"
			/>
			<div class="mt-1 flex justify-between text-[10px] font-medium text-slate-400">
				<span>{sliderMin} kW</span>
				<span>{sliderMax} kW</span>
			</div>
		</div>
	</div>
{:else}
	<button
		type="button"
		onclick={onToggle}
		aria-pressed={active}
		class="group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all {active
			? 'border-emerald-300 bg-emerald-50/40 shadow-sm ring-1 ring-emerald-200'
			: 'border-slate-200/80 bg-white shadow-2xs hover:border-slate-300 hover:shadow-xs'}"
	>
		{@render cardHeaderAndValue()}
	</button>
{/if}
