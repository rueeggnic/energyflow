<script lang="ts">
	interface Props {
		variant?: 'success' | 'error' | 'info' | 'warning';
		title?: string;
		message: string;
		dismissible?: boolean;
		actionHref?: string;
		actionLabel?: string;
	}

	let {
		variant = 'info',
		title,
		message,
		dismissible = false,
		actionHref,
		actionLabel
	}: Props = $props();

	let dismissed = $state(false);

	const styles = {
		success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
		error: 'border-rose-200 bg-rose-50 text-rose-900',
		warning: 'border-amber-200 bg-amber-50 text-amber-900',
		info: 'border-blue-200 bg-blue-50 text-blue-900'
	};

	const iconColor = {
		success: 'text-emerald-600',
		error: 'text-rose-600',
		warning: 'text-amber-600',
		info: 'text-blue-600'
	};
</script>

{#if !dismissed}
	<div
		role={variant === 'error' ? 'alert' : 'status'}
		aria-live="polite"
		class="flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm {styles[
			variant
		]}"
	>
		<div class="flex items-start gap-2.5">
			<svg
				class="mt-0.5 h-4 w-4 shrink-0 {iconColor[variant]}"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				aria-hidden="true"
			>
				{#if variant === 'success'}
					<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
				{:else if variant === 'error'}
					<circle cx="12" cy="12" r="9" />
					<path stroke-linecap="round" d="M12 8v5m0 3h.01" />
				{:else if variant === 'warning'}
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M12 3 2.5 19.5h19L12 3Zm0 7v4m0 3h.01"
					/>
				{:else}
					<circle cx="12" cy="12" r="9" />
					<path stroke-linecap="round" d="M12 11v5m0-8h.01" />
				{/if}
			</svg>

			<div>
				{#if title}
					<p class="font-semibold">{title}</p>
				{/if}
				<p class={title ? 'mt-0.5' : ''}>{message}</p>
				{#if actionHref && actionLabel}
					<a
						href={actionHref}
						class="mt-1.5 inline-block text-xs font-semibold underline hover:opacity-80"
					>
						{actionLabel} →
					</a>
				{/if}
			</div>
		</div>

		{#if dismissible}
			<button
				type="button"
				onclick={() => (dismissed = true)}
				aria-label="Meldung schliessen"
				class="rounded-md p-1 opacity-70 transition-opacity hover:opacity-100"
			>
				<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" d="M6 6l12 12M18 6 6 18" />
				</svg>
			</button>
		{/if}
	</div>
{/if}
