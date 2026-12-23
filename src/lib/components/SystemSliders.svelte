<script lang="ts">
	import { CONFIG_LIMITS } from '#lib/energy/types.ts';

	interface Props {
		pvKwp: number;
		batteryCapacityKwh: number;
		baseLoadKw: number;
		onRequestPvChange?: (nextPvKwp: number) => void;
	}

	let {
		pvKwp = $bindable(),
		batteryCapacityKwh = $bindable(),
		baseLoadKw = $bindable(),
		onRequestPvChange
	}: Props = $props();

	let previewPvKwp = $state<number | null>(null);
	let displayedPvKwp = $derived(previewPvKwp ?? pvKwp);

	let pvPct = $derived(
		((displayedPvKwp - CONFIG_LIMITS.pvKwp.min) /
			(CONFIG_LIMITS.pvKwp.max - CONFIG_LIMITS.pvKwp.min)) *
			100
	);

	function handlePvInput(event: Event) {
		const nextVal = Number((event.currentTarget as HTMLInputElement).value);
		if (!Number.isFinite(nextVal)) return;
		if (onRequestPvChange) {
			previewPvKwp = nextVal;
		} else {
			pvKwp = nextVal;
		}
	}

	function handlePvCommit(event: Event) {
		const nextVal = Number((event.currentTarget as HTMLInputElement).value);
		previewPvKwp = null;
		if (!Number.isFinite(nextVal)) return;
		if (onRequestPvChange) {
			if (Math.abs(nextVal - pvKwp) > 0.001) {
				onRequestPvChange(nextVal);
			}
		} else {
			pvKwp = nextVal;
		}
	}
	let batteryPct = $derived(
		((batteryCapacityKwh - CONFIG_LIMITS.batteryCapacityKwh.min) /
			(CONFIG_LIMITS.batteryCapacityKwh.max - CONFIG_LIMITS.batteryCapacityKwh.min)) *
			100
	);
	let baseLoadPct = $derived(
		((baseLoadKw - CONFIG_LIMITS.baseLoadKw.min) /
			(CONFIG_LIMITS.baseLoadKw.max - CONFIG_LIMITS.baseLoadKw.min)) *
			100
	);
</script>

<section class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
	<h3 class="text-base font-bold text-slate-900">Deine Anlage</h3>
	<p class="mt-0.5 text-xs text-slate-500">Passe die Werte deiner Anlage an.</p>

	<div class="mt-5 space-y-5">
		<div>
			<label for="slider-pv" class="block text-xs font-medium text-slate-500">
				Solarleistung (PV)
			</label>
			<p class="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
				{Number.isInteger(displayedPvKwp) ? displayedPvKwp : displayedPvKwp.toFixed(1)} kWp
			</p>
			<input
				id="slider-pv"
				type="range"
				min={CONFIG_LIMITS.pvKwp.min}
				max={CONFIG_LIMITS.pvKwp.max}
				step={CONFIG_LIMITS.pvKwp.step}
				value={displayedPvKwp}
				oninput={handlePvInput}
				onchange={handlePvCommit}
				style="--slider-color: #e59a1a; --slider-pct: {pvPct}%;"
				class="energy-slider mt-2.5"
			/>
			<div class="mt-1.5 flex justify-between text-[11px] text-slate-400">
				<span>{CONFIG_LIMITS.pvKwp.min} kWp</span>
				<span>{CONFIG_LIMITS.pvKwp.max} kWp</span>
			</div>
		</div>

		<div>
			<label for="slider-battery" class="block text-xs font-medium text-slate-500">
				Batteriespeicher
			</label>
			<p class="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
				{batteryCapacityKwh} kWh
			</p>
			<input
				id="slider-battery"
				type="range"
				min={CONFIG_LIMITS.batteryCapacityKwh.min}
				max={CONFIG_LIMITS.batteryCapacityKwh.max}
				step={CONFIG_LIMITS.batteryCapacityKwh.step}
				bind:value={batteryCapacityKwh}
				style="--slider-color: #22a06b; --slider-pct: {batteryPct}%;"
				class="energy-slider mt-2.5"
			/>
			<div class="mt-1.5 flex justify-between text-[11px] text-slate-400">
				<span>{CONFIG_LIMITS.batteryCapacityKwh.min} kWh</span>
				<span>{CONFIG_LIMITS.batteryCapacityKwh.max} kWh</span>
			</div>
		</div>

		<div>
			<label for="slider-baseload" class="block text-xs font-medium text-slate-500">
				Grundverbrauch Haushalt
			</label>
			<p class="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
				{baseLoadKw.toFixed(1)} kW
			</p>
			<input
				id="slider-baseload"
				type="range"
				min={CONFIG_LIMITS.baseLoadKw.min}
				max={CONFIG_LIMITS.baseLoadKw.max}
				step={CONFIG_LIMITS.baseLoadKw.step}
				bind:value={baseLoadKw}
				style="--slider-color: #4f7df3; --slider-pct: {baseLoadPct}%;"
				class="energy-slider mt-2.5"
			/>
			<div class="mt-1.5 flex justify-between text-[11px] text-slate-400">
				<span>{CONFIG_LIMITS.baseLoadKw.min} kW</span>
				<span>{CONFIG_LIMITS.baseLoadKw.max} kW</span>
			</div>
		</div>
	</div>
</section>
