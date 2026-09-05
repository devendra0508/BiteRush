import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useOwner } from '../../context/OwnerContext'
import { CATEGORIES } from '../../lib/config'
import { rupees } from '../../lib/money'
import { effectivePrice, isRescueActive } from '../../lib/rescue'
import { friendlyError } from '../../lib/validate'
import OwnerShell from '../../components/layout/OwnerShell'
import DishForm from '../../components/owner/DishForm'
import EmptyState from '../../components/ui/EmptyState'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'

/** One dish in the owner's list, with its own quick controls. */
function DishRow({ dish, onEdit, onDelete, onToggleAvailable, busy }) {
  const live = isRescueActive(dish)

  return (
    <div
      className={`flex gap-3 rounded-[20px] bg-white p-3.5 shadow-[var(--shadow-soft)] ${
        dish.is_available ? '' : 'opacity-60'
      }`}
    >
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-cream-deep">
        {dish.image_url ? (
          <img src={dish.image_url} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-2xl">🍛</div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-ink">{dish.name}</p>

        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="text-sm font-semibold text-ink">{rupees(effectivePrice(dish))}</span>
          {live && (
            <span className="text-xs text-ink-soft line-through">{rupees(dish.price)}</span>
          )}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {dish.is_rescue_deal && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                live ? 'bg-night text-amber' : 'bg-night/10 text-night'
              }`}
            >
              🌙 {dish.rescue_discount_pct}% {live ? 'live now' : 'scheduled'}
            </span>
          )}
          {!dish.is_available && (
            <span className="rounded-full bg-ink/8 px-2 py-0.5 text-[10px] font-semibold text-ink-soft">
              Sold out
            </span>
          )}
        </div>

        <div className="mt-2.5 flex items-center gap-3 text-xs font-semibold">
          <button onClick={onEdit} className="tap text-brand">
            Edit
          </button>
          <button onClick={onToggleAvailable} disabled={busy} className="tap text-ink-soft">
            {dish.is_available ? 'Mark sold out' : 'Back in stock'}
          </button>
          <button onClick={onDelete} className="tap text-danger">
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * The menu manager — add, edit, hide and delete dishes, and set up
 * Leftover Rescue discounts.
 */
export default function MenuManager() {
  const { restaurant, hasRestaurant } = useOwner()

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  // null = closed, 'new' = adding, otherwise the dish being edited
  const [editing, setEditing] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)

  const restaurantId = restaurant?.id

  useEffect(() => {
    if (!restaurantId) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)

    supabase
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at')
      .then(({ data, error: e }) => {
        if (!active) return
        if (e) setError(friendlyError(e))
        setItems(data ?? [])
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [restaurantId])

  const grouped = useMemo(
    () =>
      CATEGORIES.map((c) => ({
        ...c,
        items: items.filter((i) => i.category === c.value),
      })).filter((g) => g.items.length > 0),
    [items],
  )

  const rescueLive = items.filter((i) => i.is_available && isRescueActive(i)).length

  /** Slot a saved dish into the list, whether it is new or edited. */
  function handleSaved(row) {
    setItems((prev) =>
      prev.some((i) => i.id === row.id) ? prev.map((i) => (i.id === row.id ? row : i)) : [...prev, row],
    )
    setEditing(null)
  }

  async function toggleAvailable(dish) {
    setBusyId(dish.id)
    const { data, error: e } = await supabase
      .from('menu_items')
      .update({ is_available: !dish.is_available })
      .eq('id', dish.id)
      .select()
      .single()

    setBusyId(null)
    if (e) return setError(friendlyError(e))
    setItems((prev) => prev.map((i) => (i.id === data.id ? data : i)))
  }

  async function reallyDelete(dish) {
    setConfirmDelete(null)
    const { error: e } = await supabase.from('menu_items').delete().eq('id', dish.id)
    if (e) return setError(friendlyError(e))
    setItems((prev) => prev.filter((i) => i.id !== dish.id))
  }

  if (!hasRestaurant) {
    return (
      <OwnerShell>
        <header className="pt-10 pb-2">
          <h1 className="text-3xl text-ink">Menu</h1>
        </header>
        <EmptyState
          emoji="🏪"
          title="Pehle dukaan banao"
          body="Create your restaurant first — then you can add dishes to its menu."
          action={
            <Link to="/owner/restaurant">
              <Button variant="brand">Create my restaurant</Button>
            </Link>
          }
        />
      </OwnerShell>
    )
  }

  return (
    <OwnerShell>
      <header className="flex items-end justify-between pt-10 pb-6">
        <div>
          <h1 className="text-3xl leading-tight text-ink">Menu</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {items.length} {items.length === 1 ? 'dish' : 'dishes'}
            {rescueLive > 0 && ` · 🌙 ${rescueLive} rescue live`}
          </p>
        </div>
        <Button variant="brand" size="sm" onClick={() => setEditing('new')}>
          ＋ Add dish
        </Button>
      </header>

      {error && (
        <p className="mb-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          emoji="🍛"
          title="Menu khaali hai"
          body="Add your first dish — a name, a price and a photo is all it takes."
          action={
            <div className="flex w-full flex-col gap-3">
              <Button variant="brand" onClick={() => setEditing('new')}>
                Add your first dish
              </Button>
              <Link to="/owner/import">
                <Button variant="ghost" full>
                  📋 Import menu from a file
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <div className="space-y-8">
          {grouped.map((group) => (
            <section key={group.value}>
              <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
                {group.label} · {group.items.length}
              </h2>
              <div className="space-y-3">
                {group.items.map((dish) => (
                  <DishRow
                    key={dish.id}
                    dish={dish}
                    busy={busyId === dish.id}
                    onEdit={() => setEditing(dish)}
                    onDelete={() => setConfirmDelete(dish)}
                    onToggleAvailable={() => toggleAvailable(dish)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <DishForm
          dish={editing === 'new' ? null : editing}
          restaurantId={restaurant.id}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 px-5 pb-8">
          <div className="w-full max-w-lg rounded-[24px] bg-white p-6 shadow-[var(--shadow-lift)]">
            <h3 className="text-xl text-ink">Delete “{confirmDelete.name}”?</h3>
            <p className="mt-2 text-sm text-ink-soft">
              It disappears from your menu right away. Past orders keep the name and price
              they were placed with.
            </p>
            <div className="mt-6 flex gap-3">
              <Button variant="ghost" full onClick={() => setConfirmDelete(null)}>
                Keep it
              </Button>
              <Button variant="danger" full onClick={() => reallyDelete(confirmDelete)}>
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </OwnerShell>
  )
}
