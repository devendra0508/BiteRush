import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useCart } from '../../context/CartContext'
import { useLocationCity } from '../../context/LocationContext'
import { sameCity } from '../../lib/geo'
import { effectivePrice, isRescueActive, savings } from '../../lib/rescue'
import { rupees } from '../../lib/money'
import { friendlyError } from '../../lib/validate'
import AppShell from '../../components/layout/AppShell'
import Button from '../../components/ui/Button'

/** "starts at 9:00 pm" — for deals that are set up but not live yet. */
function startsAt(iso) {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function DealCard({ item, onAdd, qty }) {
  const price = effectivePrice(item)
  const saved = savings(item)
  const place = item.restaurants

  return (
    <div className="flex gap-4 rounded-[20px] bg-night-soft p-4">
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-night-line/40">
        {item.image_url ? (
          <img src={item.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-2xl">🍛</div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-white">{item.name}</p>
        <Link to={`/r/${place?.id}`} className="block truncate text-xs text-white/60">
          {place?.name}
        </Link>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-lg font-bold text-amber">{rupees(price)}</span>
          <span className="text-sm text-white/50 line-through">{rupees(item.price)}</span>
          <span className="rounded-full bg-amber/15 px-2 py-0.5 text-[10px] font-bold text-amber">
            {item.rescue_discount_pct}% off
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-white/60">You save {rupees(saved)}</span>
          {place?.is_open ? (
            <button
              onClick={onAdd}
              className="tap shrink-0 rounded-full bg-amber px-4 py-2 text-xs font-bold text-night"
            >
              {qty > 0 ? `In cart · ${qty}` : 'Add'}
            </button>
          ) : (
            <span className="shrink-0 text-xs font-semibold text-white/40">Closed</span>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Leftover Rescue 🌙
 *
 * Every dish a restaurant has discounted because it would otherwise be
 * thrown away tonight, from every restaurant, in one list.
 * Bachao khana, bachao paisa.
 */
export default function Rescue() {
  const { addItem, qtyOf, restaurant: cartRestaurant } = useCart()
  const { city } = useLocationCity()

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [switchPrompt, setSwitchPrompt] = useState(null)

  useEffect(() => {
    let active = true

    supabase
      .from('menu_items')
      .select('*, restaurants(id, name, is_open, city)')
      .eq('is_rescue_deal', true)
      .eq('is_available', true)
      .then(({ data, error: e }) => {
        if (!active) return
        if (e) setError(friendlyError(e))
        setItems(data ?? [])
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  // Only this city's deals — a discount in another city is no use to anyone.
  // Live now first (biggest discount at the top), then anything starting later.
  const { live, later } = useMemo(() => {
    const now = new Date()
    const all = items.filter((i) => i.restaurants && sameCity(i.restaurants.city, city))
    return {
      live: all
        .filter((i) => isRescueActive(i, now))
        .sort((a, b) => b.rescue_discount_pct - a.rescue_discount_pct),
      later: all
        .filter((i) => !isRescueActive(i, now) && i.rescue_active_from)
        .sort((a, b) => new Date(a.rescue_active_from) - new Date(b.rescue_active_from)),
    }
  }, [items, city])

  function handleAdd(item) {
    const result = addItem(item, item.restaurants)
    if (result === 'other-restaurant') setSwitchPrompt(item)
  }

  const totalSaving = live.reduce((sum, i) => sum + savings(i), 0)

  return (
    <AppShell tone="night" wide>
      <header className="pt-10 pb-6">
        <p className="text-xs font-semibold tracking-[0.18em] text-amber uppercase">
          Leftover Rescue
        </p>
        <h1 className="mt-2 flex items-center gap-3 text-4xl leading-tight text-white">
          Raat ke deals 🌙
        </h1>
        <p className="mt-2 text-[15px] text-white/70">
          Bachao khana, bachao paisa. Food that would otherwise be thrown away tonight,
          at a discount.
        </p>
      </header>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-amber" />
        </div>
      ) : error ? (
        <div className="rounded-[20px] bg-night-soft p-5 text-sm text-white/70">{error}</div>
      ) : live.length === 0 && later.length === 0 ? (
        <div className="flex flex-col items-center rounded-[20px] bg-night-soft px-6 py-14 text-center">
          <span className="text-4xl">🌙</span>
          <h3 className="mt-4 text-xl text-white">Abhi koi deal nahi</h3>
          <p className="mt-2 max-w-xs text-sm text-white/60">
            No restaurant in {city ?? 'your city'} is discounting leftovers right now.
            They usually start late in the evening — check back after 9pm.
          </p>
          <Link to="/" className="mt-6">
            <Button variant="night">Browse restaurants</Button>
          </Link>
        </div>
      ) : (
        <>
          {live.length > 0 && (
            <section>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-sm font-semibold tracking-wide text-amber uppercase">
                  Live now · {live.length}
                </h2>
                <span className="text-xs text-white/50">
                  up to {rupees(totalSaving)} of savings
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {live.map((item, i) => (
                  <div key={item.id} className="animate-rise" style={{ animationDelay: `${i * 45}ms` }}>
                    <DealCard item={item} qty={qtyOf(item.id)} onAdd={() => handleAdd(item)} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {later.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-3 text-sm font-semibold tracking-wide text-white/50 uppercase">
                Baad mein · starting later
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {later.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-night-line px-4 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-white/80">
                        {item.name}
                      </span>
                      <span className="block truncate text-xs text-white/45">
                        {item.restaurants?.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-amber/80">
                      {item.rescue_discount_pct}% from {startsAt(item.rescue_active_from)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* "Replace your cart?" — same rule as everywhere else: one restaurant per order */}
      {switchPrompt && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 px-5 pb-8">
          <div className="w-full max-w-lg rounded-[24px] bg-white p-6 shadow-[var(--shadow-lift)]">
            <h3 className="text-xl text-ink">Start a new cart?</h3>
            <p className="mt-2 text-sm text-ink-soft">
              Your cart has food from <strong className="text-ink">{cartRestaurant?.name}</strong>.
              An order can only come from one restaurant, so adding this will empty it.
            </p>
            <div className="mt-6 flex gap-3">
              <Button variant="ghost" full onClick={() => setSwitchPrompt(null)}>
                Keep old cart
              </Button>
              <Button
                variant="brand"
                full
                onClick={() => {
                  addItem(switchPrompt, switchPrompt.restaurants, { force: true })
                  setSwitchPrompt(null)
                }}
              >
                Start new
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
