<script lang="ts">
	import { tick } from 'svelte';
	import {
		DEFAULT_WEATHER_PROFILE,
		type GeocodingSuggestion,
		type LocationSelection,
		type WeatherProfile
	} from '#lib/energy/types.ts';

	interface Props {
		weather?: WeatherProfile;
		location?: string;
		solarKw: number;
		refreshing?: boolean;
		onRefresh?: () => void;
		onSelectLocation?: (location: LocationSelection) => Promise<boolean> | boolean;
	}

	let {
		weather = DEFAULT_WEATHER_PROFILE,
		location,
		solarKw,
		refreshing = false,
		onRefresh,
		onSelectLocation
	}: Props = $props();

	let displayLocation = $derived(location?.trim() || weather.location);
	let isLive = $derived(weather.source === 'live');
	let isNight = $derived(weather.isDay === false);

	let isEditing = $state(false);
	let query = $state('');
	let suggestions = $state<GeocodingSuggestion[]>([]);
	let activeIndex = $state(-1);
	let searching = $state(false);
	let applying = $state(false);
	let searchError = $state<string | null>(null);
	let dropdownOpen = $state(false);

	let inputEl = $state<HTMLInputElement | null>(null);
	let editorContainer = $state<HTMLDivElement | null>(null);

	let debounceTimer: ReturnType<typeof setTimeout> | null = null;
	let abortController: AbortController | null = null;

	function cleanupRequests() {
		if (debounceTimer) {
			clearTimeout(debounceTimer);
			debounceTimer = null;
		}
		if (abortController) {
			abortController.abort();
			abortController = null;
		}
	}

	async function openEditor(event: MouseEvent) {
		event.stopPropagation();
		if (!onSelectLocation) return;
		isEditing = true;
		query = '';
		suggestions = [];
		activeIndex = -1;
		searchError = null;
		dropdownOpen = false;
		await tick();
		inputEl?.focus();
	}

	function closeEditor() {
		cleanupRequests();
		isEditing = false;
		query = '';
		suggestions = [];
		activeIndex = -1;
		searching = false;
		searchError = null;
		dropdownOpen = false;
	}

	async function fetchSuggestions(term: string): Promise<{
		results: GeocodingSuggestion[];
		error?: string;
	}> {
		if (abortController) {
			abortController.abort();
		}
		abortController = new AbortController();

		try {
			const res = await fetch(`/api/geocoding?q=${encodeURIComponent(term)}`, {
				signal: abortController.signal
			});
			const payload = (await res.json()) as {
				results?: GeocodingSuggestion[];
				error?: string;
			};
			if (!res.ok) {
				return {
					results: [],
					error: payload.error ?? 'Standortsuche aktuell nicht erreichbar.'
				};
			}
			return { results: payload.results ?? [] };
		} catch (err) {
			if (err instanceof DOMException && err.name === 'AbortError') {
				return { results: [] };
			}
			return {
				results: [],
				error: 'Verbindung zur Standortsuche fehlgeschlagen.'
			};
		}
	}

	function handleInput() {
		searchError = null;
		activeIndex = -1;

		if (debounceTimer) {
			clearTimeout(debounceTimer);
			debounceTimer = null;
		}

		const trimmed = query.trim();
		if (trimmed.length < 2) {
			if (abortController) {
				abortController.abort();
				abortController = null;
			}
			suggestions = [];
			dropdownOpen = false;
			searching = false;
			return;
		}

		searching = true;
		debounceTimer = setTimeout(async () => {
			const { results, error } = await fetchSuggestions(trimmed);
			// Prüfen, ob das Eingabefeld inzwischen geändert oder geschlossen wurde
			if (!isEditing || query.trim() !== trimmed) return;

			searching = false;
			if (error) {
				suggestions = [];
				dropdownOpen = false;
				searchError = error;
				return;
			}

			suggestions = results;
			dropdownOpen = results.length > 0;
			if (results.length === 0) {
				searchError = 'Kein passender Standort gefunden.';
			}
		}, 260);
	}

	async function applySelection(selection: LocationSelection) {
		if (!onSelectLocation || applying) return;
		cleanupRequests();
		applying = true;
		searchError = null;

		try {
			const ok = await onSelectLocation(selection);
			if (ok) {
				closeEditor();
			} else {
				searchError = 'Wetterdaten für diesen Standort konnten nicht geladen werden.';
			}
		} catch {
			searchError = 'Wetterdaten konnten nicht geladen werden.';
		} finally {
			applying = false;
		}
	}

	async function handleSubmit(event?: SubmitEvent) {
		event?.preventDefault();
		if (applying) return;

		if (activeIndex >= 0 && suggestions[activeIndex]) {
			await applySelection(suggestions[activeIndex]);
			return;
		}

		const trimmed = query.trim();
		if (trimmed.length < 2) {
			searchError = 'Bitte mindestens 2 Zeichen (Ort oder PLZ) eingeben.';
			return;
		}

		// Falls bereits passende Vorschläge vorhanden sind und genau einer oder der erste exakt passt
		if (suggestions.length > 0) {
			const exact = suggestions.find(
				(s) =>
					s.label.toLowerCase() === trimmed.toLowerCase() ||
					s.name.toLowerCase() === trimmed.toLowerCase()
			);
			await applySelection(exact ?? suggestions[0]);
			return;
		}

		cleanupRequests();
		searching = true;
		searchError = null;

		const { results, error } = await fetchSuggestions(trimmed);
		searching = false;

		if (error) {
			searchError = error;
			return;
		}

		if (results.length === 0) {
			searchError = `Standort «${trimmed}» wurde nicht gefunden.`;
			return;
		}

		await applySelection(results[0]);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			closeEditor();
			return;
		}

		if (event.key === 'ArrowDown') {
			if (suggestions.length === 0) return;
			event.preventDefault();
			dropdownOpen = true;
			activeIndex = (activeIndex + 1) % suggestions.length;
			return;
		}

		if (event.key === 'ArrowUp') {
			if (suggestions.length === 0) return;
			event.preventDefault();
			dropdownOpen = true;
			activeIndex = activeIndex <= 0 ? suggestions.length - 1 : activeIndex - 1;
		}
	}

	function handleWindowClick(event: MouseEvent) {
		if (!isEditing) return;
		const target = event.target as Node | null;
		if (editorContainer && target && !editorContainer.contains(target)) {
			closeEditor();
		}
	}

	$effect(() => {
		return () => cleanupRequests();
	});
</script>

<svelte:window onclick={handleWindowClick} />

<section class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
	<div class="flex items-start justify-between gap-3">
		<div class="min-w-0 flex-1">
			<div class="flex items-center gap-2">
				<p class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
					Dein Standort
				</p>
				<span
					class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold {isLive
						? 'bg-emerald-50 text-emerald-700'
						: 'bg-slate-100 text-slate-500'}"
					title={isLive
						? 'Aktuelle Wetter- & Strahlungsdaten via Open-Meteo'
						: 'Standard-Wetterdaten (API-Fallback)'}
				>
					<span
						class="h-1.5 w-1.5 rounded-full {isLive ? 'bg-emerald-500' : 'bg-slate-400'}"
					></span>
					{isLive ? 'Live-Wetter' : 'Fallback'}
				</span>
			</div>

			{#if isEditing}
				<div bind:this={editorContainer} class="relative mt-1.5">
					<form onsubmit={handleSubmit} class="flex items-center gap-1">
						<div class="relative min-w-0 flex-1">
							<input
								bind:this={inputEl}
								bind:value={query}
								oninput={handleInput}
								onkeydown={handleKeydown}
								type="text"
								role="combobox"
								maxlength="80"
								autocomplete="off"
								placeholder="Ort oder PLZ eingeben…"
								aria-label="Standort oder Postleitzahl eingeben"
								aria-autocomplete="list"
								aria-controls="location-suggestions"
								aria-expanded={dropdownOpen}
								disabled={applying}
								class="w-full rounded-lg border px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:outline-none disabled:opacity-60 {searchError
									? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
									: 'border-slate-300 bg-white focus:border-emerald-500 focus:ring-emerald-200'}"
							/>
						</div>

						<button
							type="submit"
							disabled={applying}
							title="Standort übernehmen"
							aria-label="Standort übernehmen"
							class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
						>
							{#if applying || searching}
								<svg class="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
									<circle
										class="opacity-25"
										cx="12"
										cy="12"
										r="10"
										stroke="currentColor"
										stroke-width="3"
									/>
									<path
										class="opacity-75"
										fill="currentColor"
										d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4Z"
									/>
								</svg>
							{:else}
								<svg
									class="h-3.5 w-3.5"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2.2"
									aria-hidden="true"
								>
									<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
								</svg>
							{/if}
						</button>

						<button
							type="button"
							onclick={closeEditor}
							disabled={applying}
							title="Abbrechen"
							aria-label="Abbrechen"
							class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
						>
							<svg
								class="h-3.5 w-3.5"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								aria-hidden="true"
							>
								<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
							</svg>
						</button>
					</form>

					{#if dropdownOpen && suggestions.length > 0}
						<ul
							id="location-suggestions"
							role="listbox"
							aria-label="Standortvorschläge"
							class="absolute right-0 left-0 z-20 mt-1 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
						>
							{#each suggestions as suggestion, idx (suggestion.id)}
								<li role="option" aria-selected={idx === activeIndex}>
									<button
										type="button"
										onmousedown={(e) => e.preventDefault()}
										onclick={() => applySelection(suggestion)}
										onmouseenter={() => (activeIndex = idx)}
										class="flex w-full flex-col px-3 py-1.5 text-left transition-colors {idx ===
										activeIndex
											? 'bg-emerald-50 text-emerald-900'
											: 'text-slate-700 hover:bg-slate-50'}"
									>
										<span class="truncate text-xs font-medium">{suggestion.label}</span>
										{#if suggestion.admin1 && suggestion.admin1 !== suggestion.name}
											<span class="truncate text-[10px] text-slate-400">
												{suggestion.admin1}
											</span>
										{/if}
									</button>
								</li>
							{/each}
						</ul>
					{/if}

					{#if searchError}
						<p role="alert" class="mt-1 text-[11px] font-medium text-rose-600">
							{searchError}
						</p>
					{/if}
				</div>
			{:else if onSelectLocation}
				<button
					type="button"
					onclick={openEditor}
					title="Standort ändern"
					class="group mt-1 inline-flex max-w-full items-center gap-1.5 rounded-md text-left text-[15px] font-semibold tracking-tight text-slate-800 transition-colors hover:text-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none"
				>
					<span class="truncate">{displayLocation}</span>
					<svg
						class="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-emerald-600"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.9"
						aria-hidden="true"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79l-4 1 1-4L16.862 4.487Z"
						/>
					</svg>
				</button>
			{:else}
				<h3 class="mt-1 truncate text-[15px] font-semibold tracking-tight text-slate-800">
					{displayLocation}
				</h3>
			{/if}

			<p class="mt-3 text-lg font-bold tracking-tight text-slate-900">
				{weather.conditionLabel} · {weather.temperatureC}°C
			</p>

			{#if typeof weather.cloudCoverPercent === 'number' || typeof weather.solarRadiationWm2 === 'number'}
				<p class="mt-0.5 text-[11px] text-slate-400">
					{#if typeof weather.cloudCoverPercent === 'number'}
						Bewölkung: {weather.cloudCoverPercent}%
					{/if}
					{#if typeof weather.cloudCoverPercent === 'number' && typeof weather.solarRadiationWm2 === 'number'}
						·
					{/if}
					{#if typeof weather.solarRadiationWm2 === 'number'}
						Strahlung: {weather.solarRadiationWm2} W/m²{#if isNight} (Nacht){/if}
					{/if}
				</p>
			{/if}

			{#if onRefresh}
				<p class="mt-0.5 text-[11px]">
					<button
						type="button"
						onclick={onRefresh}
						disabled={refreshing}
						class="font-medium text-slate-500 underline hover:text-slate-800 disabled:opacity-50"
					>
						{refreshing ? 'Lädt…' : 'Aktualisieren'}
					</button>
				</p>
			{/if}
		</div>

		<div
			class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-50 {weather.icon ===
			'sun'
				? 'text-amber-500'
				: weather.icon === 'moon'
					? 'text-indigo-500'
					: weather.icon === 'partly-cloudy'
						? 'text-amber-500'
						: weather.icon === 'rain' || weather.icon === 'snow'
							? 'text-blue-500'
							: weather.icon === 'storm'
								? 'text-indigo-600'
								: 'text-slate-500'}"
			aria-hidden="true"
		>
			{#if weather.icon === 'sun'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
					<circle cx="12" cy="12" r="4" />
					<path
						stroke-linecap="round"
						d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77"
					/>
				</svg>
			{:else if weather.icon === 'moon'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"
					/>
				</svg>
			{:else if weather.icon === 'partly-cloudy'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path stroke-linecap="round" d="M12 3v1.5M5.6 5.6l1.1 1.1M18.4 5.6l-1.1 1.1M4 11h1.5" />
					<path d="M9.5 11.5a3.5 3.5 0 0 1 6.2-2.2" />
					<path
						stroke="#64748b"
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M7 19h10.5a3.5 3.5 0 0 0 .7-6.93A4.75 4.75 0 0 0 8.8 11 3.75 3.75 0 0 0 7 19Z"
					/>
				</svg>
			{:else if weather.icon === 'rain'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path
						stroke="#64748b"
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 15h11a3.5 3.5 0 0 0 .7-6.93A5 5 0 0 0 8.2 7 3.75 3.75 0 0 0 6.5 15Z"
					/>
					<path stroke-linecap="round" d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5" />
				</svg>
			{:else if weather.icon === 'snow'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path
						stroke="#64748b"
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 15h11a3.5 3.5 0 0 0 .7-6.93A5 5 0 0 0 8.2 7 3.75 3.75 0 0 0 6.5 15Z"
					/>
					<circle cx="8.5" cy="19" r="1" fill="currentColor" />
					<circle cx="12.5" cy="20" r="1" fill="currentColor" />
					<circle cx="16.5" cy="19" r="1" fill="currentColor" />
				</svg>
			{:else if weather.icon === 'storm'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path
						stroke="#64748b"
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 15h11a3.5 3.5 0 0 0 .7-6.93A5 5 0 0 0 8.2 7 3.75 3.75 0 0 0 6.5 15Z"
					/>
					<path stroke-linecap="round" stroke-linejoin="round" d="M13 15l-2 3.5h2.5L11.5 22" />
				</svg>
			{:else if weather.icon === 'fog'}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 14h11a3.5 3.5 0 0 0 .7-6.93A5 5 0 0 0 8.2 6 3.75 3.75 0 0 0 6.5 14Z"
					/>
					<path stroke-linecap="round" d="M5 17.5h14M7 20.5h10" />
				</svg>
			{:else}
				<svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.5 18h11a4 4 0 0 0 .8-7.92A5.5 5.5 0 0 0 7.6 8.5 4.25 4.25 0 0 0 6.5 18Z"
					/>
				</svg>
			{/if}
		</div>
	</div>

	<div class="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-sm">
		<span class="text-slate-500">Aktuelle Solarleistung:</span>
		<span class="font-bold {solarKw > 0 ? 'text-emerald-700' : 'text-slate-500'}">
			{solarKw.toFixed(1)} kW
		</span>
	</div>
</section>
