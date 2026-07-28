/**
 * An on/off switch with a label beside it — used for "open for orders",
 * "available today" and "this is a rescue deal".
 *
 * Pass `dark` when it sits on one of the night-coloured Rescue panels.
 */
export default function Toggle({ checked, onChange, label, hint, disabled = false, dark = false }) {
  return (
    <label
      className={`flex items-center justify-between gap-4 ${
        disabled ? 'opacity-50' : 'cursor-pointer'
      }`}
    >
      <span className="min-w-0">
        <span className={`block text-[15px] font-semibold ${dark ? 'text-white' : 'text-ink'}`}>
          {label}
        </span>
        {hint && (
          <span className={`mt-0.5 block text-xs ${dark ? 'text-white/60' : 'text-ink-soft'}`}>
            {hint}
          </span>
        )}
      </span>

      <span className="relative shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        {/* The track is a groove cut into the surface… */}
        <span
          className={`block h-7 w-12 rounded-full transition-colors
            shadow-[inset_0_2px_4px_rgba(0,0,0,0.28),inset_0_-1px_0_rgba(255,255,255,0.35)] ${
              checked ? (dark ? 'bg-amber' : 'bg-brand') : dark ? 'bg-white/20' : 'bg-ink/15'
            }`}
        />
        {/* …and the knob is a little domed cap sliding along it. */}
        <span
          className={`absolute top-1 left-1 h-5 w-5 rounded-full
            bg-gradient-to-b from-white to-[#e9e2d6]
            shadow-[0_2px_3px_rgba(26,26,26,0.35),inset_0_1px_0_rgba(255,255,255,0.95)]
            transition-transform ${checked ? 'translate-x-5' : ''}`}
        />
      </span>
    </label>
  )
}
