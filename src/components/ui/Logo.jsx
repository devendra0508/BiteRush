/**
 * The Bite-Rush logo.
 *
 * The mark is a lightning bolt with a bite taken out of it, crumbs still
 * flying — the rush and the bite in one shape. Drawn inline so it never
 * has to load.
 *
 * <LogoMark />  just the bolt tile
 * <Logo />      mark + the "BiteRush" wordmark, for headers
 */

export function LogoMark({ className = 'h-8 w-8' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#1B4332" />
      <path d="M16 2h32a14 14 0 0 1 14 14v6H2v-6A14 14 0 0 1 16 2z" fill="#fff" opacity="0.07" />
      {/* the bolt's own shadow, pressed into the tile */}
      <path d="M31 8 L12 38.5 h13.5 L21 60.5 L52 26.5 H37.5 L46 8 Z" fill="#0d2418" opacity="0.55" />
      {/* the bolt: the rush */}
      <path d="M31 5.5 L12 36 h13.5 L21 58 L52 24 H37.5 L46 5.5 Z" fill="#F2A900" />
      {/* lit top edge */}
      <path d="M31 5.5 L46 5.5 L42.8 13.5 L27 13.5 Z" fill="#FFC94D" />
      {/* the bite */}
      <circle cx="45" cy="13" r="6.5" fill="#1B4332" />
      <circle cx="38.5" cy="8" r="4" fill="#1B4332" />
      {/* crumbs */}
      <circle cx="53" cy="9" r="1.8" fill="#FFC94D" />
      <circle cx="55.5" cy="15.5" r="1.3" fill="#FFC94D" />
      <circle cx="50" cy="3.8" r="1.1" fill="#FFC94D" />
    </svg>
  )
}

/**
 * Mark + wordmark. `dark` flips the text for night surfaces.
 * size: 'md' for headers, 'lg' for the login screen.
 */
export default function Logo({ size = 'md', dark = false, className = '' }) {
  const mark = size === 'lg' ? 'h-12 w-12' : 'h-8 w-8'
  const text = size === 'lg' ? 'text-3xl' : 'text-2xl'

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark className={`${mark} rounded-[25%] shadow-[0_2px_4px_rgba(26,26,26,0.25),inset_0_1px_0_rgba(255,255,255,0.2)]`} />
      <span className={`font-display leading-none font-bold tracking-tight ${text}`}>
        <span className={dark ? 'text-white' : 'text-brand'}>Bite</span>
        <span className="text-amber">Rush</span>
      </span>
    </span>
  )
}
