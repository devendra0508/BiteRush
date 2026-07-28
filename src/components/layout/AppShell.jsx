import BottomNav from './BottomNav'
import TopNav from './TopNav'

/**
 * The frame every customer screen sits inside.
 *
 * On a phone: a centred mobile column with the bottom navigation bar.
 * On a desktop: a Swiggy-style top bar instead, and — when `wide` is on —
 * the content spreads out into a proper web layout.
 *
 * `tone="night"` switches to the dark Rescue Deals background.
 */
export default function AppShell({ children, padded = true, tone = 'cream', wide = false }) {
  return (
    <div className={`min-h-dvh ${tone === 'night' ? 'bg-night' : 'bg-cream'}`}>
      <TopNav />
      <div
        className={`mx-auto pb-24 md:pb-16 ${wide ? 'max-w-lg md:max-w-6xl' : 'max-w-lg'} ${
          padded ? 'px-5' : ''
        }`}
      >
        {children}
      </div>
      <BottomNav />
    </div>
  )
}
