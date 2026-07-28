/** A labelled multi-line box, engraved into the paper like <Input>. */
export default function Textarea({ label, hint, error, className = '', ...props }) {
  return (
    <label className="block">
      {label && (
        <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
      )}
      <textarea
        rows={3}
        className={`w-full resize-y rounded-2xl border bg-white px-4 py-3 text-[15px] text-ink
          shadow-[inset_0_2px_4px_rgba(26,26,26,0.07),inset_0_-1px_0_rgba(255,255,255,0.7)]
          placeholder:text-ink-soft/60
          focus:border-brand focus:shadow-[inset_0_2px_4px_rgba(26,26,26,0.07),0_0_0_3px_rgba(27,67,50,0.12)] focus:outline-none
          ${error ? 'border-danger' : 'border-ink/15'} ${className}`}
        {...props}
      />
      {hint && !error && <span className="mt-1.5 block text-xs text-ink-soft">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs text-danger">{error}</span>}
    </label>
  )
}
