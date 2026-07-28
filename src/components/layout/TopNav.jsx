import { Link, NavLink } from 'react-router-dom'
import { useCart } from '../../context/CartContext'
import LocationBar from './LocationBar'
import Logo from '../ui/Logo'

/** One link in the desktop navigation. Active = pressed into the tray. */
function Item({ to, badge = 0, children }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `tap relative flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
          isActive
            ? 'bg-brand-wash text-brand shadow-[inset_0_2px_3px_rgba(27,67,50,0.18),inset_0_-1px_0_rgba(255,255,255,0.7)]'
            : 'text-ink-soft hover:text-ink'
        }`
      }
    >
      {children}
      {badge > 0 && (
        <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber px-1 text-[10px] font-bold text-ink shadow-[0_1px_2px_rgba(26,26,26,0.3),inset_0_1px_0_rgba(255,255,255,0.5)]">
          {badge}
        </span>
      )}
    </NavLink>
  )
}

/**
 * The desktop header — Swiggy-style top bar with the logo, the location,
 * and the main destinations. Phones never see this; they keep the bottom
 * navigation instead.
 */
export default function TopNav() {
  const { totals } = useCart()

  return (
    <header className="sticky top-0 z-40 hidden bg-gradient-to-b from-white to-cream-deep shadow-[inset_0_-1px_0_rgba(26,26,26,0.06),0_6px_16px_rgba(26,26,26,0.07)] md:block">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-2.5">
        {/* Logo */}
        <Link to="/" className="tap shrink-0">
          <Logo />
        </Link>

        {/* Where the food is going */}
        <div className="w-80 min-w-0 border-l border-ink/8 pl-6">
          <LocationBar />
        </div>

        {/* The destinations */}
        <nav className="ml-auto flex items-center gap-1">
          <Item to="/">Home</Item>
          <Item to="/rescue">🌙 Rescue</Item>
          <Item to="/budget">🎯 Budget</Item>
          <Item to="/cart" badge={totals.count}>
            Cart
          </Item>
          <Item to="/account">Account</Item>
        </nav>
      </div>
    </header>
  )
}
