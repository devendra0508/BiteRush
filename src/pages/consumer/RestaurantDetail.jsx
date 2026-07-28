import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useCart } from '../../context/CartContext'
import { CATEGORIES } from '../../lib/config'
import { rupees } from '../../lib/money'
import AppShell from '../../components/layout/AppShell'
import MenuItemCard from '../../components/restaurant/MenuItemCard'
import EmptyState from '../../components/ui/EmptyState'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'

/** A restaurant's page: cover photo, then its menu grouped by category. */
export default function RestaurantDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addItem, setQty, qtyOf, totals, restaurant: cartRestaurant } = useCart()

  const [restaurant, setRestaurant] = useState(null)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // Set when someone adds a dish while holding a cart from a different place
  const [switchPrompt, setSwitchPrompt] = useState(null)

  useEffect(() => {
    let active = true

    async function load() {
      const [{ data: place, error: e1 }, { data: menu, error: e2 }] = await Promise.all([
        supabase.from('restaurants').select('*').eq('id', id).maybeSingle(),
        supabase.from('menu_items').select('*').eq('restaurant_id', id).order('name'),
      ])

      if (!active) return
      if (e1 || e2) setError((e1 ?? e2).message)
      setRestaurant(place ?? null)
      setItems(menu ?? [])
      setLoading(false)
    }

    load()
    return () => {
      active = false
    }
  }, [id])

  /** Group the dishes under their category headings, in a sensible order. */
  const grouped = useMemo(() => {
    return CATEGORIES.map((c) => ({
      ...c,
      items: items.filter((i) => i.category === c.value),
    })).filter((g) => g.items.length > 0)
  }, [items])

  function handleAdd(item) {
    const result = addItem(item, restaurant)
    // Cart already holds food from somewhere else — ask before replacing it.
    if (result === 'other-restaurant') setSwitchPrompt(item)
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex justify-center py-24">
          <Spinner />
        </div>
      </AppShell>
    )
  }

  if (!restaurant) {
    return (
      <AppShell>
        <EmptyState
          emoji="🤷"
          title="Restaurant not found"
          body={error || 'This restaurant may have been removed.'}
          action={
            <Button variant="brand" onClick={() => navigate('/')}>
              Back to home
            </Button>
          }
        />
      </AppShell>
    )
  }

  return (
    <AppShell padded={false}>
      {/* Cover photo */}
      <div className="relative aspect-[16/10] bg-cream-deep">
        {restaurant.image_url ? (
          <img
            src={restaurant.image_url}
            alt={restaurant.name}
            className={`h-full w-full object-cover ${restaurant.is_open ? '' : 'grayscale'}`}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-5xl">🍽️</div>
        )}

        <Link
          to="/"
          aria-label="Go back"
          className="tap absolute top-5 left-5 flex h-10 w-10 items-center justify-center rounded-full bg-cream/95 text-lg font-bold text-ink shadow-[var(--shadow-soft)] backdrop-blur"
        >
          ←
        </Link>

        {!restaurant.is_open && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/55">
            <span className="rounded-full bg-cream px-5 py-2 text-sm font-semibold text-ink">
              Abhi band hai · Closed
            </span>
          </div>
        )}
      </div>

      {/* Name + description, lifted over the photo */}
      <div className="relative -mt-6 rounded-t-[28px] bg-cream px-5 pt-6">
        <h1 className="text-3xl leading-tight text-ink">{restaurant.name}</h1>
        {restaurant.description && (
          <p className="mt-2 text-[15px] text-ink-soft">{restaurant.description}</p>
        )}
        {restaurant.address && (
          <p className="mt-2 text-sm text-ink-soft/80">📍 {restaurant.address}</p>
        )}

        {/* Menu */}
        {grouped.length === 0 ? (
          <EmptyState
            emoji="📋"
            title="Menu aa raha hai"
            body="This restaurant has not added any dishes yet."
          />
        ) : (
          <div className="mt-8 space-y-8">
            {grouped.map((group) => (
              <section key={group.value}>
                <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
                  {group.label}
                </h2>
                <div className="space-y-3">
                  {group.items.map((item) => (
                    <MenuItemCard
                      key={item.id}
                      item={item}
                      qty={qtyOf(item.id)}
                      onAdd={() => handleAdd(item)}
                      onIncrease={() => setQty(item.id, qtyOf(item.id) + 1)}
                      onDecrease={() => setQty(item.id, qtyOf(item.id) - 1)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Floating "view cart" bar */}
      {totals.count > 0 && (
        <div className="fixed inset-x-0 bottom-[68px] z-30 px-5">
          <Link
            to="/cart"
            className="tap mx-auto flex max-w-lg items-center justify-between rounded-full bg-brand px-5 py-4 text-white shadow-[var(--shadow-lift)]"
          >
            <span className="text-sm font-semibold">
              {totals.count} {totals.count === 1 ? 'item' : 'items'} · {rupees(totals.subtotal)}
            </span>
            <span className="text-sm font-bold">View cart →</span>
          </Link>
        </div>
      )}

      {/* "Replace your cart?" confirm sheet */}
      {switchPrompt && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 px-5 pb-8">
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
                  addItem(switchPrompt, restaurant, { force: true })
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
