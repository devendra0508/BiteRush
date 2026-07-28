import { NavLink } from 'react-router-dom'
import { useCart } from '../../context/CartContext'

/** Simple line icons, drawn inline so there is no icon library to load. */
const icons = {
  home: (
    <path d="M3 10.5 12 3l9 7.5M5.5 9.5V20h13V9.5" strokeLinecap="round" strokeLinejoin="round" />
  ),
  cart: (
    <>
      <path d="M3 5h2.2l2 11h10.2l2-8H6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="9.5" cy="19.5" r="1.4" />
      <circle cx="17" cy="19.5" r="1.4" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20.5c1.4-3.7 4.2-5.5 7.5-5.5s6.1 1.8 7.5 5.5" strokeLinecap="round" />
    </>
  ),
}

function Item({ to, icon, label, badge }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `tap relative flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium ${
          isActive ? 'text-brand' : 'text-ink-soft'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {/* The active tab sits in a little well pressed into the tray */}
          <span
            className={`relative rounded-2xl px-4 py-1 transition-all ${
              isActive
                ? 'bg-brand-wash shadow-[inset_0_2px_3px_rgba(27,67,50,0.2),inset_0_-1px_0_rgba(255,255,255,0.7)]'
                : ''
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={isActive ? 2.2 : 1.7}
              className="h-6 w-6"
            >
              {icons[icon]}
            </svg>
            {badge > 0 && (
              <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber px-1 text-[10px] font-bold text-ink shadow-[0_1px_2px_rgba(26,26,26,0.3),inset_0_1px_0_rgba(255,255,255,0.5)]">
                {badge}
              </span>
            )}
          </span>
          {label}
        </>
      )}
    </NavLink>
  )
}

export default function BottomNav() {
  const { totals } = useCart()

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 bg-gradient-to-b from-white to-cream-deep shadow-[0_-1px_0_rgba(255,255,255,0.9),0_-2px_0_rgba(26,26,26,0.06),0_-10px_20px_rgba(26,26,26,0.1)] md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex max-w-lg">
        <Item to="/" icon="home" label="Home" />
        <Item to="/cart" icon="cart" label="Cart" badge={totals.count} />
        <Item to="/account" icon="user" label="Account" />
      </div>
    </nav>
  )
}
