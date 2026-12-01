<script lang="ts">
	interface Props {
		variant?: 'success' | 'error' | 'info' | 'warning';
		title?: string;
		message: string;
	}

	let { variant = 'info', title, message }: Props = $props();

	const styles = {
		success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
		error: 'border-rose-200 bg-rose-50 text-rose-900',
		warning: 'border-amber-200 bg-amber-50 text-amber-900',
		info: 'border-blue-200 bg-blue-50 text-blue-900'
	};
</script>

<div
	role={variant === 'error' ? 'alert' : 'status'}
	aria-live="polite"
	class="rounded-xl border px-4 py-3 text-sm {styles[variant]}"
>
	{#if title}
		<p class="font-semibold">{title}</p>
	{/if}
	<p class={title ? 'mt-0.5' : ''}>{message}</p>
</div>
