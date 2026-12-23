<script lang="ts">
	interface Props {
		open: boolean;
		title: string;
		description: string;
		fromLabel: string;
		toLabel: string;
		loading?: boolean;
		error?: string | null;
		onConfirm: () => void;
		onCancel: () => void;
	}

	let {
		open,
		title,
		description,
		fromLabel,
		toLabel,
		loading = false,
		error = null,
		onConfirm,
		onCancel
	}: Props = $props();

	function handleKeydown(event: KeyboardEvent) {
		if (!open || loading) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			onCancel();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4">
		<button
			type="button"
			aria-label="Dialog schliessen"
			disabled={loading}
			onclick={onCancel}
			class="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
		></button>
		<div
			role="dialog"
			aria-modal="true"
			aria-labelledby="confirm-reset-title"
			class="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
		>
			<div class="flex items-start gap-3.5">
				<div
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600"
					aria-hidden="true"
				>
					<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
						/>
					</svg>
				</div>

				<div class="min-w-0 flex-1">
					<h3 id="confirm-reset-title" class="text-base font-bold text-slate-900">
						{title}
					</h3>
					<p class="mt-1.5 text-sm leading-relaxed text-slate-600">
						{description}
					</p>
				</div>
			</div>

			<div
				class="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs"
			>
				<div class="min-w-0">
					<span class="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
						Bisher
					</span>
					<span class="font-semibold text-slate-700">{fromLabel}</span>
				</div>
				<span class="text-slate-400" aria-hidden="true">→</span>
				<div class="min-w-0 text-right">
					<span class="block text-[10px] font-semibold tracking-wider text-amber-600 uppercase">
						Neu
					</span>
					<span class="font-bold text-slate-900">{toLabel}</span>
				</div>
			</div>

			<p
				class="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900"
			>
				Alle bisher aufgezeichneten 5-Minuten-Verlaufsdaten in MongoDB werden dabei unwiderruflich
				zurückgesetzt und ab dem neuen Stand neu gestartet.
			</p>

			{#if error}
				<p
					role="alert"
					class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800"
				>
					{error}
				</p>
			{/if}

			<div class="mt-5 flex flex-wrap items-center justify-end gap-2.5">
				<button
					type="button"
					onclick={onCancel}
					disabled={loading}
					class="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
				>
					Abbrechen
				</button>
				<button
					type="button"
					onclick={onConfirm}
					disabled={loading}
					class="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-amber-700 disabled:opacity-60"
				>
					{#if loading}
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
						Setze zurück…
					{:else}
						Ändern &amp; Daten zurücksetzen
					{/if}
				</button>
			</div>
		</div>
	</div>
{/if}
