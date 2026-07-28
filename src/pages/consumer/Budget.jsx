import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useCart } from '../../context/CartContext'
import { useLocationCity } from '../../context/LocationContext'
import { sameCity } from '../../lib/geo'
import { comboShape, findCombos } from '../../lib/combos'
import { rupees } from '../../lib/money'
import { friendlyError, isSaneAmount } from '../../lib/validate'
import { isRescueActive } from '../../lib/rescue'
import AppShell from '../../components/layout/AppShell'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'

/** The amounts people actually type, one tap away. */
const QUICK = [150, 200, 300, 500]

function ComboCard({ combo, restaurant, onAdd }) {
  return (
    <div className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
            {comboShape(combo)}
          </p>
          <Link to={`/r/${restaurant.id}`} className="text-sm font-semibold text-brand">
            {restaurant.name}
          </Link>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xl font-bold text-ink">{rupees(combo.total)}</p>
          <p className="text-[11px] text-ink-soft">{rupees(combo.left)} left</p>
        </div>
      </div>

      <ul className="mt-4 space-y-2 border-t border-ink/8 pt-4 text-sm">
        {combo.items.map((item, i) => (
          <li key={item.id} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-ink">
              {item.name}
              {isRescueActive(item) && <span className="ml-1.5 text-xs">🌙</span>}
            </span>
            <span className="shrink-0 text-ink-soft">{rupees(combo.prices[i])}</span>
          </li>
        ))}
      </ul>

      {combo.saved > 0 && (
        <p className="mt-3 rounded-xl bg-brand-wash px-3 py-2 text-xs font-semibold text-brand">
          🌙 {rupees(combo.saved)} of that is rescued food
        </p>
      )}

      <div className="mt-4">
        <Button variant="brand" full onClick={onAdd}>
          Add this combo
        </Button>
      </div>
    </div>
  )
}

/**
 * Reverse Order 🎯
 *
 * The normal way round: pick food, see the price. Here you give the budget
 * first and the app works backwards to the best meals you can afford.
 */
export default function Budget() {
  const { addItems, restaurant: cartRestaurant, isEmpty } = useCart()
  const { city } = useLocationCity()
  const navigate = useNavigate()

  const [budget, setBudget] = useState('')
  const [places, setPlaces] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(null) // combo waiting on a "replace cart?" answer

  useEffect(() => {
    let active = true

    async function load() {
      const [{ data: restaurants, error: e1 }, { data: menu, error: e2 }] = await Promise.all([
        supabase.from('restaurants').select('id, name, is_open, city').eq('is_open', true),
        supabase.from('menu_items').select('*').eq('is_available', true),
      ])

      if (!active) return
      if (e1 || e2) setError(friendlyError(e1 ?? e2))
      setPlaces(restaurants ?? [])
      setItems(menu ?? [])
      setLoading(false)
    }

    load()
    return () => {
      active = false
    }
  }, [])

  /** The best couple of combos from each open restaurant in this city. */
  const results = useMemo(() => {
    const money = Number(budget)
    if (!isSaneAmount(money, { min: 1, max: 100000 })) return []

    return places
      .filter((place) => sameCity(place.city, city))
      .map((place) => ({
        place,
        combos: findCombos(
          items.filter((i) => i.restaurant_id === place.id),
          money,
          { limit: 2 },
        ),
      }))
      .filter((r) => r.combos.length > 0)
      .sort((a, b) => b.combos[0].total - a.combos[0].total)
      .slice(0, 6)
  }, [places, items, budget, city])

  /** Put every dish in the combo into the cart, then show it. */
  function addCombo(combo, place, { force = false } = {}) {
    const needsFresh = !isEmpty && cartRestaurant && cartRestaurant.id !== place.id
    if (needsFresh && !force) {
      setPending({ combo, place })
      return
    }

    addItems(combo.items, place, { force })
    setPending(null)
    navigate('/cart')
  }

  const money = Number(budget)
  const searched = Number.isFinite(money) && money > 0

  return (
    <AppShell wide>
      <header className="pt-10 pb-6">
        <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">
          Reverse Order
        </p>
        <h1 className="mt-2 text-4xl leading-tight text-ink">Kitna budget hai? 🎯</h1>
        <p className="mt-2 text-[15px] text-ink-soft">
          Tell us what you can spend and we will work backwards to the best meals under it.
        </p>
      </header>

      {/* The budget box */}
      <div className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <div className="flex items-center gap-3">
          <span className="text-3xl font-bold text-ink-soft">₹</span>
          <input
            type="number"
            min="1"
            inputMode="numeric"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="200"
            maxLength={6}
            className="w-full min-w-0 border-none bg-transparent text-4xl font-bold text-ink placeholder:text-ink-soft/30 focus:outline-none"
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {QUICK.map((amount) => (
            <button
              key={amount}
              onClick={() => setBudget(String(amount))}
              className={`tap rounded-full px-4 py-2 text-sm font-semibold ${
                String(amount) === budget
                  ? 'bg-brand text-white'
                  : 'border border-ink/12 text-ink-soft'
              }`}
            >
              {rupees(amount)}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      {/* Results */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : !searched ? (
        <div className="px-6 py-16 text-center">
          <span className="text-4xl">🎯</span>
          <p className="mt-4 text-sm text-ink-soft">
            Enter a budget above — even ₹100 usually buys something good.
          </p>
        </div>
      ) : results.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <span className="text-4xl">🙁</span>
          <h3 className="mt-4 text-xl text-ink">Itne mein kuch nahi mila</h3>
          <p className="mt-2 text-sm text-ink-soft">
            Nothing in {city ?? 'your city'} fits under {rupees(money)} right now. Try a
            slightly bigger budget.
          </p>
        </div>
      ) : (
        <>
          <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
            Under {rupees(money)}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map(({ place, combos }) =>
              combos.map((combo, i) => (
                <div
                  key={`${place.id}-${i}`}
                  className="animate-rise"
                  style={{ animationDelay: `${i * 45}ms` }}
                >
                  <ComboCard
                    combo={combo}
                    restaurant={place}
                    onAdd={() => addCombo(combo, place)}
                  />
                </div>
              )),
            )}
          </div>
        </>
      )}

      {/* "Replace your cart?" */}
      {pending && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 px-5 pb-8">
          <div className="w-full max-w-lg rounded-[24px] bg-white p-6 shadow-[var(--shadow-lift)]">
            <h3 className="text-xl text-ink">Start a new cart?</h3>
            <p className="mt-2 text-sm text-ink-soft">
              Your cart has food from <strong className="text-ink">{cartRestaurant?.name}</strong>.
              An order can only come from one restaurant, so this combo will replace it.
            </p>
            <div className="mt-6 flex gap-3">
              <Button variant="ghost" full onClick={() => setPending(null)}>
                Keep old cart
              </Button>
              <Button
                variant="brand"
                full
                onClick={() => addCombo(pending.combo, pending.place, { force: true })}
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
