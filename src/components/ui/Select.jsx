/** A labelled dropdown. Options are passed in as <option> children. */
export default function Select({ label, hint, error, className = '', children, ...props }) {
  return (
    <label className="block">
      {label && (
        <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
      )}
      <div className="relative">
        <select
          className={`w-full appearance-none rounded-2xl border bg-white px-4 py-3 pr-10 text-[15px] text-ink
            shadow-[inset_0_2px_4px_rgba(26,26,26,0.07),inset_0_-1px_0_rgba(255,255,255,0.7)]
            focus:border-brand focus:shadow-[inset_0_2px_4px_rgba(26,26,26,0.07),0_0_0_3px_rgba(27,67,50,0.12)] focus:outline-none
            ${error ? 'border-danger' : 'border-ink/15'} ${className}`}
          {...props}
        >
          {children}
        </select>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-ink-soft"
        >
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      {hint && !error && <span className="mt-1.5 block text-xs text-ink-soft">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs text-danger">{error}</span>}
    </label>
  )
}
