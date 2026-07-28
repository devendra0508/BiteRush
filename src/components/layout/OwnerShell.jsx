import { NavLink } from 'react-router-dom'
import { useOwner } from '../../context/OwnerContext'
import Logo from '../ui/Logo'

/** Line icons drawn inline, same approach as the customer nav. */
const icons = {
  dash: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>
  ),
  menu: (
    <>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" strokeLinecap="round" />
      <circle cx="4.6" cy="6.5" r="1.1" />
      <circle cx="4.6" cy="12" r="1.1" />
      <circle cx="4.6" cy="17.5" r="1.1" />
    </>
  ),
  orders: (
    <>
      <path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z" strokeLinejoin="round" />
      <path d="M9.5 8.5h5M9.5 12.5h5" strokeLinecap="round" />
    </>
  ),
  shop: (
    <>
      <path d="M4 9.5V20h16V9.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 9.5 5 4h14l2 5.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" strokeLinejoin="round" />
    </>
  ),
}

function Item({ to, icon, label, badge, end = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `tap relative flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium ${
          isActive ? 'text-brand' : 'text-ink-soft'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {/* Active tab sits in a well pressed into the tray */}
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
              strokeWidth={isActive ? 2 : 1.6}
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

/**
 * The frame every owner screen sits inside.
 *
 * When an owner runs more than one place, a row of chips at the top switches
 * between them — everything below (menu, orders, stats) follows the choice.
 */
export default function OwnerShell({ children }) {
  const { restaurants, activeId, setActiveId, liveCount } = useOwner()

  return (
    <div className="min-h-dvh bg-cream">
      {/* Desktop: the tabs live in a top bar, Swiggy-web style */}
      <header className="sticky top-0 z-40 hidden bg-gradient-to-b from-white to-cream-deep shadow-[inset_0_-1px_0_rgba(26,26,26,0.06),0_6px_16px_rgba(26,26,26,0.07)] md:block">
        <div className="mx-auto flex max-w-3xl items-center gap-6 px-6 py-2.5">
          <span className="flex shrink-0 items-center gap-2">
            <Logo />
            <span className="text-sm font-semibold text-ink-soft">Partner 🧑‍🍳</span>
          </span>
          <nav className="ml-auto flex items-center gap-1">
            {[
              ['/owner', 'Home', true],
              ['/owner/menu', 'Menu', false],
              ['/owner/orders', 'Orders', false],
              ['/owner/restaurant', 'Shop', false],
            ].map(([to, label, end]) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `tap relative rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-wash text-brand shadow-[inset_0_2px_3px_rgba(27,67,50,0.18),inset_0_-1px_0_rgba(255,255,255,0.7)]'
                      : 'text-ink-soft hover:text-ink'
                  }`
                }
              >
                {label}
                {label === 'Orders' && liveCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber px-1 text-[10px] font-bold text-ink shadow-[0_1px_2px_rgba(26,26,26,0.3),inset_0_1px_0_rgba(255,255,255,0.5)]">
                    {liveCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      {restaurants.length > 1 && (
        <div className="sticky top-0 z-30 border-b border-ink/8 bg-cream/95 backdrop-blur-md">
          <div className="no-scrollbar mx-auto flex max-w-lg gap-2 overflow-x-auto px-5 py-3 md:max-w-3xl">
            {restaurants.map((r) => (
              <button
                key={r.id}
                onClick={() => setActiveId(r.id)}
                className={`tap shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold ${
                  r.id === activeId
                    ? 'bg-brand text-white'
                    : 'border border-ink/12 bg-white text-ink-soft'
                }`}
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mx-auto max-w-lg px-5 pb-28 md:max-w-3xl md:pb-16">{children}</div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 bg-gradient-to-b from-white to-cream-deep shadow-[0_-1px_0_rgba(255,255,255,0.9),0_-2px_0_rgba(26,26,26,0.06),0_-10px_20px_rgba(26,26,26,0.1)] md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex max-w-lg">
          <Item to="/owner" icon="dash" label="Home" end />
          <Item to="/owner/menu" icon="menu" label="Menu" />
          <Item to="/owner/orders" icon="orders" label="Orders" badge={liveCount} />
          <Item to="/owner/restaurant" icon="shop" label="Shop" />
        </div>
      </nav>
    </div>
  )
}
