<script lang="ts">
	import { CONFIG_LIMITS } from '#lib/energy/types.ts';

	interface Props {
		pvKwp: number;
		batteryCapacityKwh: number;
		baseLoadKw: number;
	}

	let {
		pvKwp = $bindable(),
		batteryCapacityKwh = $bindable(),
		baseLoadKw = $bindable()
	}: Props = $props();
</script>

<section class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
	<h3 class="text-base font-bold text-slate-900">Deine Anlage</h3>
	<p class="mt-0.5 text-xs text-slate-500">Passe die Werte deiner Anlage an.</p>

	<div class="mt-5 space-y-5">
		<div>
			<label for="slider-pv" class="block text-xs font-medium text-slate-500">
				Solarleistung (PV)
			</label>
			<p class="mt-0.5 text-2xl font-bold text-slate-900">
				{Number.isInteger(pvKwp) ? pvKwp : pvKwp.toFixed(1)} kWp
			</p>
			<input
				id="slider-pv"
				type="range"
				min={CONFIG_LIMITS.pvKwp.min}
				max={CONFIG_LIMITS.pvKwp.max}
				step={CONFIG_LIMITS.pvKwp.step}
				bind:value={pvKwp}
				class="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-amber-500"
			/>
			<div class="mt-1 flex justify-between text-[11px] text-slate-400">
				<span>{CONFIG_LIMITS.pvKwp.min} kWp</span>
				<span>{CONFIG_LIMITS.pvKwp.max} kWp</span>
			</div>
		</div>

		<div>
			<label for="slider-battery" class="block text-xs font-medium text-slate-500">
				Batteriespeicher
			</label>
			<p class="mt-0.5 text-2xl font-bold text-slate-900">{batteryCapacityKwh} kWh</p>
			<input
				id="slider-battery"
				type="range"
				min={CONFIG_LIMITS.batteryCapacityKwh.min}
				max={CONFIG_LIMITS.batteryCapacityKwh.max}
				step={CONFIG_LIMITS.batteryCapacityKwh.step}
				bind:value={batteryCapacityKwh}
				class="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-emerald-600"
			/>
			<div class="mt-1 flex justify-between text-[11px] text-slate-400">
				<span>{CONFIG_LIMITS.batteryCapacityKwh.min} kWh</span>
				<span>{CONFIG_LIMITS.batteryCapacityKwh.max} kWh</span>
			</div>
		</div>

		<div>
			<label for="slider-baseload" class="block text-xs font-medium text-slate-500">
				Grundverbrauch Haushalt
			</label>
			<p class="mt-0.5 text-2xl font-bold text-slate-900">{baseLoadKw.toFixed(1)} kW</p>
			<input
				id="slider-baseload"
				type="range"
				min={CONFIG_LIMITS.baseLoadKw.min}
				max={CONFIG_LIMITS.baseLoadKw.max}
				step={CONFIG_LIMITS.baseLoadKw.step}
				bind:value={baseLoadKw}
				class="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-blue-600"
			/>
			<div class="mt-1 flex justify-between text-[11px] text-slate-400">
				<span>{CONFIG_LIMITS.baseLoadKw.min} kW</span>
				<span>{CONFIG_LIMITS.baseLoadKw.max} kW</span>
			</div>
		</div>
	</div>
</section>
