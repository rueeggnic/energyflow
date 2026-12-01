<script lang="ts">
	import { DEFAULT_WEATHER_PROFILE } from '#lib/energy/types.ts';

	interface Props {
		location?: string;
		solarKw: number;
		conditionLabel?: string;
		temperatureC?: number;
	}

	let {
		location = DEFAULT_WEATHER_PROFILE.location,
		solarKw,
		conditionLabel = DEFAULT_WEATHER_PROFILE.conditionLabel,
		temperatureC = DEFAULT_WEATHER_PROFILE.temperatureC
	}: Props = $props();
</script>

<section class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
	<div class="flex items-start justify-between gap-3">
		<div>
			<p class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">Dein Standort</p>
			<p class="mt-0.5 text-sm font-medium text-slate-700">{location}</p>
			<p class="mt-3 text-lg font-bold text-slate-900">
				{conditionLabel} · {temperatureC}°C
			</p>
		</div>

		<div class="rounded-xl bg-slate-50 p-2 text-slate-500" aria-hidden="true">
			<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M6.5 18h11a4 4 0 0 0 .8-7.92A5.5 5.5 0 0 0 7.6 8.5 4.25 4.25 0 0 0 6.5 18Z"
				/>
			</svg>
		</div>
	</div>

	<div class="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-sm">
		<span class="text-slate-500">Aktuelle Solarleistung:</span>
		<span class="font-bold text-emerald-700">{solarKw.toFixed(1)} kW</span>
	</div>
</section>
