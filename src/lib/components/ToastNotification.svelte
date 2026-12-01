<script lang="ts">
	interface Props {
		variant?: 'success' | 'error' | 'info';
		message: string;
		actionHref?: string;
		actionLabel?: string;
		durationMs?: number;
	}

	let {
		variant = 'success',
		message,
		actionHref,
		actionLabel,
		durationMs = 5000
	}: Props = $props();

	let visible = $state(true);

	$effect(() => {
		visible = true;
		if (!message || durationMs <= 0) return;

		const timer = setTimeout(() => {
			visible = false;
		}, durationMs);

		return () => clearTimeout(timer);
	});

	const styles = {
		success: 'border-emerald-200 bg-white text-slate-900 shadow-lg ring-1 ring-emerald-100',
		error: 'border-rose-200 bg-white text-slate-900 shadow-lg ring-1 ring-rose-100',
		info: 'border-blue-200 bg-white text-slate-900 shadow-lg ring-1 ring-blue-100'
	};

	const dotStyles = {
		success: 'bg-emerald-500',
		error: 'bg-rose-500',
		info: 'bg-blue-500'
	};
</script>

{#if visible && message}
	<div
		role={variant === 'error' ? 'alert' : 'status'}
		aria-live="polite"
		class="fixed right-4 bottom-4 z-50 w-full max-w-sm rounded-2xl border p-4 sm:right-6 sm:bottom-6 {styles[
			variant
		]}"
	>
		<div class="flex items-start justify-between gap-3">
			<div class="flex items-start gap-2.5">
				<span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full {dotStyles[variant]}"></span>
				<div class="text-sm">
					<p class="font-medium text-slate-800">{message}</p>
					{#if actionHref && actionLabel}
						<a
							href={actionHref}
							class="mt-1 inline-block text-xs font-semibold text-emerald-700 underline hover:text-emerald-800"
						>
							{actionLabel} →
						</a>
					{/if}
				</div>
			</div>

			<button
				type="button"
				onclick={() => (visible = false)}
				aria-label="Hinweis schliessen"
				class="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
			>
				<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" d="M6 6l12 12M18 6 6 18" />
				</svg>
			</button>
		</div>
	</div>
{/if}
