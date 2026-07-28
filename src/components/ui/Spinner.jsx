/** Full-screen loading state, shown while we check who is logged in. */
export function FullPageSpinner({ label = 'Ek second…' }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-cream">
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand/20 border-t-brand" />
      <p className="text-sm text-ink-soft">{label}</p>
    </div>
  )
}

/** Small inline spinner for inside cards and lists. */
export default function Spinner({ className = '' }) {
  return (
    <div
      className={`h-5 w-5 animate-spin rounded-full border-2 border-brand/20 border-t-brand ${className}`}
    />
  )
}
