import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../../context/CartContext'
import { effectivePrice, isRescueActive } from '../../lib/rescue'
import { rupees } from '../../lib/money'
import { splitBill, unassignedLines } from '../../lib/split'
import { clean, isSaneName } from '../../lib/validate'
import { TAX_PCT } from '../../lib/config'
import AppShell from '../../components/layout/AppShell'
import EmptyState from '../../components/ui/EmptyState'
import Button from '../../components/ui/Button'

/**
 * The cart.
 *
 * This is where Split Cart happens: add the people you are eating with,
 * tap a dish to say whose it is, and everyone gets their own payment link
 * once the order is placed.
 */
export default function Cart() {
  const { restaurant, lines, totals, setQty, clearCart, isEmpty, people, addPerson, removePerson, assignLine } =
    useCart()
  const navigate = useNavigate()

  // Splitting is "on" as soon as there is somebody to split with.
  const [splitting, setSplitting] = useState(people.length > 0)
  const [newPerson, setNewPerson] = useState('')

  const shares = splitting ? splitBill({ lines, people, deliveryFee: totals.deliveryFee, tax: totals.tax }) : []
  const unclaimed = unassignedLines(lines, people)

  function handleAddPerson(e) {
    e.preventDefault()
    const name = clean(newPerson, 40)
    if (!isSaneName(name, 40)) return
    addPerson(name)
    setNewPerson('')
  }

  function handleCheckout() {
    navigate('/checkout')
  }

  if (isEmpty) {
    return (
      <AppShell>
        <header className="pt-10 pb-2">
          <h1 className="text-3xl text-ink">Your cart</h1>
        </header>
        <EmptyState
          emoji="🛒"
          title="Cart khaali hai"
          body="Nothing here yet. Browse the restaurants and add something tasty."
          action={
            <Button variant="brand" onClick={() => navigate('/')}>
              Browse restaurants
            </Button>
          }
        />
      </AppShell>
    )
  }

  return (
    <AppShell wide>
      <header className="flex items-end justify-between pt-10 pb-5">
        <div>
          <h1 className="text-3xl text-ink">Your cart</h1>
          {restaurant && (
            <Link to={`/r/${restaurant.id}`} className="text-sm text-brand underline underline-offset-4">
              from {restaurant.name}
            </Link>
          )}
        </div>
        <button onClick={clearCart} className="tap pb-1 text-xs font-semibold text-ink-soft">
          Clear
        </button>
      </header>

      {/* Phone: one column. Desktop: dishes on the left, the bill parked
          on the right where the eye expects a checkout summary. */}
      <div className="md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start md:gap-8">
        <div className="md:min-w-0">

      {/* Items */}
      <div className="space-y-3">
        {lines.map((line) => {
          const onOffer = isRescueActive(line)
          const price = effectivePrice(line)
          return (
            <div
              key={line.id}
              className="rounded-[20px] bg-white p-3.5 shadow-[var(--shadow-soft)]"
            >
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-cream-deep">
                  {line.image_url ? (
                    <img src={line.image_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xl">🍛</div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-ink">{line.name}</p>
                  <div className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="text-sm text-ink">{rupees(price)}</span>
                    {onOffer && (
                      <span className="text-xs text-ink-soft line-through">
                        {rupees(line.price)}
                      </span>
                    )}
                  </div>
                  {onOffer && (
                    <span className="mt-1 inline-block rounded-full bg-night px-2 py-0.5 text-[9px] font-semibold text-amber">
                      🌙 rescued
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-brand-wash px-1 py-1">
                  <button
                    onClick={() => setQty(line.id, line.qty - 1)}
                    aria-label={`Remove one ${line.name}`}
                    className="tap flex h-7 w-7 items-center justify-center rounded-full text-lg leading-none font-bold text-brand"
                  >
                    −
                  </button>
                  <span className="min-w-5 text-center text-sm font-bold text-brand">
                    {line.qty}
                  </span>
                  <button
                    onClick={() => setQty(line.id, line.qty + 1)}
                    aria-label={`Add another ${line.name}`}
                    className="tap flex h-7 w-7 items-center justify-center rounded-full text-lg leading-none font-bold text-brand"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Split Cart: whose dish is this? */}
              {splitting && people.length > 0 && (
                <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto border-t border-ink/8 pt-3">
                  {people.map((person) => (
                    <button
                      key={person}
                      onClick={() =>
                        assignLine(line.id, line.assignedTo === person ? null : person)
                      }
                      className={`tap shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        line.assignedTo === person
                          ? 'bg-brand text-white'
                          : 'border border-ink/12 text-ink-soft'
                      }`}
                    >
                      {person}
                    </button>
                  ))}
                  {!line.assignedTo && (
                    <span className="shrink-0 self-center px-1 text-xs text-ink-soft">
                      · sabka (shared)
                    </span>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* ---- Split Cart 💸 ---- */}
      <div className="mt-6 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg text-ink">Split kar lo 💸</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Har banda apna link se sirf apna hissa bhare.
            </p>
          </div>
          <button
            onClick={() => {
              if (splitting) people.forEach(removePerson)
              setSplitting(!splitting)
            }}
            className={`tap shrink-0 rounded-full px-4 py-2 text-xs font-bold ${
              splitting ? 'bg-brand text-white' : 'border border-ink/15 text-ink'
            }`}
          >
            {splitting ? 'On' : 'Split'}
          </button>
        </div>

        {splitting && (
          <div className="mt-4 border-t border-ink/8 pt-4">
            <form onSubmit={handleAddPerson} className="flex gap-2">
              <input
                value={newPerson}
                onChange={(e) => setNewPerson(e.target.value)}
                placeholder="Add a name — Riya, Arjun…"
                maxLength={20}
                className="min-w-0 flex-1 rounded-full border border-ink/12 bg-white px-4 py-2.5 text-sm focus:border-brand focus:outline-none"
              />
              <Button type="submit" size="sm" variant="ghost" disabled={!newPerson.trim()}>
                Add
              </Button>
            </form>

            {people.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {people.map((person) => (
                  <span
                    key={person}
                    className="flex items-center gap-1.5 rounded-full bg-brand-wash px-3 py-1.5 text-xs font-semibold text-brand"
                  >
                    {person}
                    <button
                      onClick={() => removePerson(person)}
                      aria-label={`Remove ${person}`}
                      className="tap text-brand/60"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}

            {people.length === 0 ? (
              <p className="mt-3 text-xs text-ink-soft">
                Add everyone who is eating, then tap a dish above to say whose it is.
              </p>
            ) : (
              <>
                <dl className="mt-4 space-y-2 border-t border-ink/8 pt-4 text-sm">
                  {shares.map((s) => (
                    <div key={s.name} className="flex justify-between">
                      <dt className="text-ink-soft">
                        {s.name}
                        <span className="ml-1.5 text-xs">
                          ({s.items.length || 'no'} {s.items.length === 1 ? 'dish' : 'dishes'})
                        </span>
                      </dt>
                      <dd className="font-semibold text-ink">{rupees(s.amount)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-xs text-ink-soft">
                  {unclaimed.length > 0
                    ? `${unclaimed.length} unassigned ${unclaimed.length === 1 ? 'dish is' : 'dishes are'} shared equally, along with delivery and tax.`
                    : 'Delivery and tax are shared equally.'}
                </p>
              </>
            )}
          </div>
        )}
      </div>

        </div>

        {/* ---- The bill: sticky sidebar on a desktop ---- */}
        <div className="md:sticky md:top-24">

      {/* Bill */}
      <div className="mt-6 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)] md:mt-0">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
          Bill details
        </h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Item total</dt>
            <dd className="text-ink">{rupees(totals.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Delivery fee</dt>
            <dd className="text-ink">{rupees(totals.deliveryFee)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Taxes ({TAX_PCT}%)</dt>
            <dd className="text-ink">{rupees(totals.tax)}</dd>
          </div>
          <div className="mt-3 flex justify-between border-t border-ink/8 pt-3 text-base font-bold">
            <dt className="text-ink">To pay</dt>
            <dd className="text-ink">{rupees(totals.total)}</dd>
          </div>
        </dl>

        {totals.saved > 0 && (
          <p className="mt-3 rounded-xl bg-brand-wash px-3 py-2 text-xs font-semibold text-brand">
            🌙 You saved {rupees(totals.saved)} by rescuing food from waste
          </p>
        )}
      </div>

      {/* Checkout */}
      <div className="mt-5">
        <Button variant="brand" size="lg" full onClick={handleCheckout}>
          Proceed to Pay · {rupees(totals.total)}
        </Button>
      </div>

        </div>
      </div>
    </AppShell>
  )
}
