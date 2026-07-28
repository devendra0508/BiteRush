/**
 * The app's button — styled like a real, physical push-button.
 *
 * Each one is a little slab: lit along its top edge, standing on a darker
 * rim, throwing a soft shadow. Pressing it moves it DOWN onto its rim, the
 * way a real button collapses under your thumb.
 *
 * variant: 'primary'  amber, for the main action on a screen
 *          'brand'    emerald, for confirming things
 *          'ghost'    paper, for secondary actions
 *          'night'    for use on the dark Rescue Deals screens
 *          'danger'   for deleting things
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  full = false,
  loading = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  const sizes = {
    sm: 'px-4 py-2 text-sm',
    md: 'px-5 py-3 text-[15px]',
    lg: 'px-6 py-4 text-base',
  }

  // The rim under each button is simply a darker sibling of its face colour.
  const variants = {
    primary: `text-ink bg-gradient-to-b from-amber-soft to-amber
      shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_4px_0_#b57f00,0_7px_12px_rgba(26,26,26,0.18)]
      active:translate-y-[3px]
      active:shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_1px_0_#b57f00,0_2px_4px_rgba(26,26,26,0.15)]`,
    brand: `text-white bg-gradient-to-b from-brand-soft to-brand
      shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_4px_0_#0d2418,0_7px_12px_rgba(27,67,50,0.3)]
      active:translate-y-[3px]
      active:shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_1px_0_#0d2418,0_2px_4px_rgba(27,67,50,0.25)]`,
    ghost: `text-ink bg-gradient-to-b from-white to-cream-deep border border-ink/10
      shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_3px_0_rgba(26,26,26,0.12),0_5px_8px_rgba(26,26,26,0.08)]
      active:translate-y-[2px]
      active:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_0_rgba(26,26,26,0.12),0_2px_3px_rgba(26,26,26,0.07)]`,
    night: `text-night bg-gradient-to-b from-amber-soft to-amber
      shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_4px_0_#b57f00,0_7px_12px_rgba(0,0,0,0.35)]
      active:translate-y-[3px]
      active:shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_1px_0_#b57f00,0_2px_4px_rgba(0,0,0,0.3)]`,
    danger: `text-danger bg-gradient-to-b from-white to-[#faece9] border border-danger/25
      shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_3px_0_rgba(179,38,30,0.25),0_5px_8px_rgba(26,26,26,0.08)]
      active:translate-y-[2px]
      active:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_0_rgba(179,38,30,0.25),0_2px_3px_rgba(26,26,26,0.07)]`,
  }

  return (
    <button
      disabled={disabled || loading}
      className={`tap inline-flex items-center justify-center gap-2 rounded-full font-semibold
        disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50
        ${sizes[size]} ${variants[variant]} ${full ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  )
}
