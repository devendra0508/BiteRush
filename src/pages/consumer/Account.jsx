import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { ORDER_FLOW } from '../../lib/config'
import { rupees } from '../../lib/money'
import AppShell from '../../components/layout/AppShell'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Spinner from '../../components/ui/Spinner'

/** How many orders show before "View more orders". */
const PAGE = 3

/**
 * Food-saver levels 🌙 — how many rescue dishes you have bought decides
 * your title. Pure fun, zero database.
 */
const LEVELS = [
  { at: 0, title: 'Naya Foodie', emoji: '🍽️' },
  { at: 1, title: 'Bachao Beginner', emoji: '🌱' },
  { at: 5, title: 'Rescue Ranger', emoji: '🦸' },
  { at: 12, title: 'Midnight Saver', emoji: '🌙' },
  { at: 25, title: 'Raat ka Raja', emoji: '👑' },
]

function levelFor(rescued) {
  const current = [...LEVELS].reverse().find((l) => rescued >= l.at) ?? LEVELS[0]
  const next = LEVELS[LEVELS.indexOf(current) + 1] ?? null
  return { current, next }
}

/** The coloured status pill on an order card. */
function StatusChip({ status }) {
  if (status === 'delivered') {
    return (
      <span className="shrink-0 rounded-full bg-brand-wash px-2.5 py-1 text-[11px] font-bold text-brand">
        Delivered ✓
      </span>
    )
  }
  if (status === 'cancelled') {
    return (
      <span className="shrink-0 rounded-full bg-ink/8 px-2.5 py-1 text-[11px] font-bold text-ink-soft">
        Cancelled
      </span>
    )
  }
  const label = ORDER_FLOW.find((s) => s.value === status)?.label ?? status
  return (
    <span className="shrink-0 rounded-full bg-amber px-2.5 py-1 text-[11px] font-bold text-ink">
      {label} · live
    </span>
  )
}

/** "23 Jul, 9:22 pm" */
function orderedAt(iso) {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/**
 * My Account — who you are, your saved places, and your order history with
 * one-tap reorder. The boring-but-vital bits (edit profile, log out) live
 * in the ⋮ menu at the top.
 */
export default function Account() {
  const { session, user, profile, signOut, refreshProfile } = useAuth()
  const { addItems, restaurant: cartRestaurant } = useCart()
  const navigate = useNavigate()

  const [orders, setOrders] = useState([])
  const [loadingOrders, setLoadingOrders] = useState(true)
  const [shownCount, setShownCount] = useState(PAGE)

  const [menuOpen, setMenuOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [saving, setSaving] = useState(false)

  const [busyOrder, setBusyOrder] = useState(null)
  const [confirmReorder, setConfirmReorder] = useState(null)
  const [note, setNote] = useState('')

  const userId = session?.user?.id

  useEffect(() => {
    if (!userId) {
      setLoadingOrders(false)
      return
    }
    let active = true

    supabase
      .from('orders')
      .select(
        'id, status, total, created_at, order_items(qty, unit_price, name_snapshot, menu_item_id, menu_items(price)), restaurants(id, name, address, city)',
      )
      .eq('customer_id', userId)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (!active) return
        setOrders(data ?? [])
        setLoadingOrders(false)
      })

    return () => {
      active = false
    }
  }, [userId])

  /**
   * Your impact, worked out from the orders themselves.
   *
   * A dish counts as "rescued" when you paid less than its menu price —
   * that gap IS the rescue discount, and it doubles as your money saved.
   */
  const impact = useMemo(() => {
    let rescued = 0
    let saved = 0
    let meals = 0

    for (const order of orders) {
      if (order.status === 'cancelled') continue
      meals += 1
      for (const line of order.order_items ?? []) {
        const menuPrice = Number(line.menu_items?.price)
        const paid = Number(line.unit_price)
        if (Number.isFinite(menuPrice) && paid < menuPrice) {
          rescued += line.qty
          saved += (menuPrice - paid) * line.qty
        }
      }
    }

    return { rescued, saved, meals, ...levelFor(rescued) }
  }, [orders])

  /**
   * Reorder: put the same dishes back in the cart at today's prices.
   * Dishes that have since been removed or sold out are skipped.
   */
  async function reorder(order, { force = false } = {}) {
    setBusyOrder(order.id)
    setNote('')

    const ids = order.order_items.map((l) => l.menu_item_id).filter(Boolean)
    const { data: dishes } = await supabase
      .from('menu_items')
      .select('*')
      .in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
      .eq('is_available', true)

    setBusyOrder(null)

    if (!dishes?.length) {
      setNote('Un dishes mein se koi ab available nahi hai — the menu has moved on.')
      return
    }

    // One entry per plate, so quantities carry over.
    const plates = []
    for (const line of order.order_items) {
      const dish = dishes.find((d) => d.id === line.menu_item_id)
      if (dish) for (let i = 0; i < line.qty; i++) plates.push(dish)
    }

    const restaurant = { id: order.restaurants.id, name: order.restaurants.name }
    const result = addItems(plates, restaurant, { force })

    if (result === 'other-restaurant') {
      setConfirmReorder(order)
      return
    }

    if (dishes.length < new Set(ids).size) {
      // Some of it made it, some did not — say so on the way to the cart.
      setNote('Kuch dishes ab menu par nahi hain, baaki cart mein daal di.')
    }
    navigate('/cart')
  }

  async function saveProfile(e) {
    e.preventDefault()
    setSaving(true)
    await supabase
      .from('profiles')
      .update({ full_name: editName.trim() || null, phone: editPhone.trim() || null })
      .eq('id', userId)
    await refreshProfile()
    setSaving(false)
    setEditing(false)
  }

  const shown = orders.slice(0, shownCount)

  return (
    <AppShell wide>
      {/* Phone: one column. Desktop: profile rail on the left (sticky),
          order history spreading out on the right. */}
      <div className="md:grid md:grid-cols-[360px_minmax(0,1fr)] md:items-start md:gap-8 md:pt-8">
        <div className="md:sticky md:top-20">
      {/* ---- Header: who you are ---- */}
      <div className="-mx-5 bg-brand-wash px-5 pt-8 pb-6 md:mx-0 md:rounded-[24px] md:px-6 md:pt-6 md:shadow-[var(--shadow-soft)]">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl tracking-wide text-ink uppercase">My Account</h1>

          {/* ⋮ menu */}
          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Account menu"
              className="tap flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg font-bold text-ink shadow-[var(--shadow-soft)]"
            >
              ⋮
            </button>
            {menuOpen && (
              <>
                <button
                  aria-hidden
                  tabIndex={-1}
                  onClick={() => setMenuOpen(false)}
                  className="fixed inset-0 z-30 cursor-default"
                />
                <div className="absolute right-0 z-40 mt-2 w-44 overflow-hidden rounded-2xl bg-ink text-white shadow-[var(--shadow-lift)]">
                  <button
                    onClick={() => {
                      setMenuOpen(false)
                      setEditName(profile?.full_name ?? '')
                      setEditPhone(profile?.phone ?? '')
                      setEditing(true)
                    }}
                    className="tap block w-full px-4 py-3 text-left text-sm font-semibold"
                  >
                    Edit Profile
                  </button>
                  <button
                    onClick={signOut}
                    className="tap block w-full border-t border-white/10 px-4 py-3 text-left text-sm font-semibold"
                  >
                    Log out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <p className="mt-3 text-xl font-semibold text-ink">
          {profile?.full_name ?? 'Naam add karo'}
        </p>
        <p className="mt-1 text-sm text-ink-soft">
          {profile?.phone && <>+91 · {profile.phone}</>}
          {profile?.phone && user?.email && ' · '}
          {user?.email}
        </p>
      </div>

      {/* ---- Bachao Board: your food-saving impact ---- */}
      {!loadingOrders && (
        <section className="mt-5 overflow-hidden rounded-[20px] bg-night p-5 text-white shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-night-soft text-3xl">
              {impact.current.emoji}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold tracking-[0.14em] text-white/50 uppercase">
                Food saver level
              </p>
              <h2 className="truncate text-xl text-amber">{impact.current.title}</h2>
            </div>
          </div>

          {/* Road to the next title */}
          {impact.next ? (
            <div className="mt-4">
              <div className="h-2 overflow-hidden rounded-full bg-night-soft">
                <div
                  className="h-full rounded-full bg-amber transition-all duration-700"
                  style={{
                    width: `${Math.min(100, (impact.rescued / impact.next.at) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs text-white/60">
                {impact.next.at - impact.rescued} more rescue{' '}
                {impact.next.at - impact.rescued === 1 ? 'dish' : 'dishes'} to{' '}
                <span className="font-semibold text-amber">
                  {impact.next.emoji} {impact.next.title}
                </span>
              </p>
            </div>
          ) : (
            <p className="mt-4 text-xs text-white/60">
              Top level. Aap se bada food saver koi nahi 🙇
            </p>
          )}

          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-night-line pt-4 text-center">
            <div>
              <p className="text-xl font-bold text-white">{impact.rescued}</p>
              <p className="mt-0.5 text-[11px] text-white/60">dishes rescued 🌙</p>
            </div>
            <div>
              <p className="text-xl font-bold text-amber">{rupees(impact.saved)}</p>
              <p className="mt-0.5 text-[11px] text-white/60">paisa bachaya 💸</p>
            </div>
            <div>
              <p className="text-xl font-bold text-white">{impact.meals}</p>
              <p className="mt-0.5 text-[11px] text-white/60">meals ordered 🍽️</p>
            </div>
          </div>

          {impact.rescued === 0 && (
            <Link
              to="/rescue"
              className="tap mt-4 block rounded-full bg-amber py-2.5 text-center text-sm font-bold text-night"
            >
              Rescue your first dish tonight →
            </Link>
          )}
        </section>
      )}

      {/* ---- Quick tiles: the three things worth one tap ---- */}
      <div className="mt-5 grid grid-cols-3 gap-3">
        <Link
          to="/location"
          className="tap flex flex-col items-start gap-2 rounded-[18px] bg-white p-4 shadow-[var(--shadow-soft)]"
        >
          <span className="text-xl">📍</span>
          <span className="text-[13px] leading-tight font-semibold text-ink">
            Saved Addresses
          </span>
        </Link>
        <Link
          to="/rescue"
          className="tap flex flex-col items-start gap-2 rounded-[18px] bg-night p-4 shadow-[var(--shadow-soft)]"
        >
          <span className="text-xl">🌙</span>
          <span className="text-[13px] leading-tight font-semibold text-amber">
            Rescue Deals
          </span>
        </Link>
        <Link
          to="/budget"
          className="tap flex flex-col items-start gap-2 rounded-[18px] bg-white p-4 shadow-[var(--shadow-soft)]"
        >
          <span className="text-xl">🎯</span>
          <span className="text-[13px] leading-tight font-semibold text-ink">
            Reverse Order
          </span>
        </Link>
      </div>
        </div>

        {/* ---- Right side: the order history ---- */}
        <div className="md:min-w-0">
      {note && (
        <p className="mt-4 rounded-2xl bg-amber/15 px-4 py-3 text-sm text-ink md:mt-0 md:mb-5">
          {note}
        </p>
      )}

      {/* ---- Orders ---- */}
      <h2 className="mt-7 mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase md:mt-0">
        Past orders
      </h2>

      {loadingOrders ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-[20px] bg-white px-5 py-10 text-center shadow-[var(--shadow-soft)]">
          <span className="text-3xl">🧾</span>
          <p className="mt-3 text-sm text-ink-soft">
            Abhi tak koi order nahi. Your orders and one-tap reorder will live here.
          </p>
          <div className="mt-5">
            <Button variant="brand" onClick={() => navigate('/')}>
              Browse restaurants
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            {shown.map((order) => {
              const lines = order.order_items ?? []
              const extra = lines.length - 2
              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-soft)]"
                >
                  {/* Restaurant + status — tap through to tracking */}
                  <Link to={`/order/${order.id}`} className="tap block p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-[16px] font-semibold text-ink">
                          {order.restaurants?.name ?? 'Restaurant'}
                        </h3>
                        <p className="truncate text-xs text-ink-soft">
                          {order.restaurants?.address ?? order.restaurants?.city ?? ''}
                        </p>
                      </div>
                      <StatusChip status={order.status} />
                    </div>

                    {/* What was in it */}
                    <div className="mt-3 space-y-1 border-t border-ink/8 pt-3">
                      {lines.slice(0, 2).map((l, i) => (
                        <p key={i} className="truncate text-sm text-ink">
                          <span className="mr-2 rounded-md bg-cream-deep px-1.5 py-0.5 text-[11px] font-bold text-ink-soft">
                            {l.qty}×
                          </span>
                          {l.name_snapshot}
                        </p>
                      ))}
                      {extra > 0 && (
                        <p className="text-xs text-ink-soft">+ {extra} more</p>
                      )}
                    </div>
                  </Link>

                  {/* Reorder */}
                  <div className="px-4 pb-4">
                    <button
                      onClick={() => reorder(order)}
                      disabled={busyOrder === order.id}
                      className="tap w-full rounded-full bg-brand-wash py-2.5 text-sm font-bold text-brand disabled:opacity-50"
                    >
                      {busyOrder === order.id ? 'Ek second…' : 'REORDER ↻'}
                    </button>
                    <p className="mt-2.5 text-center text-xs text-ink-soft">
                      Ordered {orderedAt(order.created_at)} · Bill Total{' '}
                      <strong className="text-ink">{rupees(order.total)}</strong>
                    </p>
                  </div>
                </article>
              )
            })}
          </div>

          {orders.length > shownCount && (
            <button
              onClick={() => setShownCount((n) => n + PAGE)}
              className="tap mt-4 w-full py-2 text-center text-sm font-bold text-brand"
            >
              VIEW MORE ORDERS ⌄
            </button>
          )}
        </>
      )}
        </div>
      </div>

      {/* ---- Edit profile sheet ---- */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-6">
          <form
            onSubmit={saveProfile}
            className="animate-rise w-full max-w-lg rounded-t-[28px] bg-cream p-6 pb-10 sm:rounded-[28px]"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="text-2xl text-ink">Edit profile</h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Close"
                className="tap flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg text-ink-soft shadow-[var(--shadow-soft)]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <Input
                label="Your name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Ashutosh Tiwari"
              />
              <Input
                label="Phone"
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="98765 43210"
              />
              <p className="text-xs text-ink-soft">
                Email badalna ho toh a new account is the way — it is your login.
              </p>
              <Button type="submit" variant="brand" size="lg" full loading={saving}>
                Save changes
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* ---- "Replace your cart?" before a reorder wipes it ---- */}
      {confirmReorder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 px-5 pb-8 sm:items-center sm:pb-0">
          <div className="w-full max-w-lg rounded-[24px] bg-white p-6 shadow-[var(--shadow-lift)]">
            <h3 className="text-xl text-ink">Start a new cart?</h3>
            <p className="mt-2 text-sm text-ink-soft">
              Your cart has food from{' '}
              <strong className="text-ink">{cartRestaurant?.name}</strong>. Reordering
              from <strong className="text-ink">{confirmReorder.restaurants?.name}</strong>{' '}
              will replace it.
            </p>
            <div className="mt-6 flex gap-3">
              <Button variant="ghost" full onClick={() => setConfirmReorder(null)}>
                Keep old cart
              </Button>
              <Button
                variant="brand"
                full
                onClick={() => {
                  const order = confirmReorder
                  setConfirmReorder(null)
                  reorder(order, { force: true })
                }}
              >
                Reorder
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
