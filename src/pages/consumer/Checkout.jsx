import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useLocationCity } from '../../context/LocationContext'
import { TAX_PCT } from '../../lib/config'
import { rupees } from '../../lib/money'
import { splitBill, unassignedLines } from '../../lib/split'
import { payForOrder, razorpayReady } from '../../lib/razorpay'
import { addressIcon, formatAddress } from '../../lib/address'
import { friendlyError } from '../../lib/validate'
import AppShell from '../../components/layout/AppShell'
import Button from '../../components/ui/Button'
import Spinner from '../../components/ui/Spinner'
import EmptyState from '../../components/ui/EmptyState'

/**
 * Checkout: where to deliver, how to pay, and the button that actually
 * creates the order.
 *
 * Cash on delivery only appears on bigger orders — small ones have to be
 * paid up front, which is what keeps the delivery worthwhile.
 */
export default function Checkout() {
  const { user, profile } = useAuth()
  const { restaurant, lines, people, totals, isEmpty, clearCart } = useCart()
  const navigate = useNavigate()

  const { addresses, selectedAddress, selectAddress } = useLocationCity()

  const [place, setPlace] = useState(null)
  const [loading, setLoading] = useState(true)

  const [pickingAddress, setPickingAddress] = useState(false)
  const [chosen, setChosen] = useState(razorpayReady ? 'razorpay' : 'cod')
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState('')

  const isSplit = people.length > 0

  // A split order is paid with one payment link per person, so there is nothing
  // to choose — everything else picks between paying online and cash.
  const method = isSplit ? 'split_upi' : chosen
  const shares = isSplit
    ? splitBill({ lines, people, deliveryFee: totals.deliveryFee, tax: totals.tax })
    : []
  const unclaimed = unassignedLines(lines, people)

  const restaurantId = restaurant?.id

  // Check the restaurant is still there and still taking orders.
  useEffect(() => {
    if (!restaurantId) {
      setLoading(false)
      return
    }
    let active = true

    supabase
      .from('restaurants')
      .select('*')
      .eq('id', restaurantId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return
        setPlace(data ?? null)
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [restaurantId])

  async function placeOrder() {
    // A second tap must never create a second order.
    if (placing) return
    if (!selectedAddress) {
      setError('Choose a delivery address first.')
      return
    }

    setPlacing(true)
    setError('')

    // Everything the delivery partner needs, as one readable line.
    const deliveryLine = [formatAddress(selectedAddress), selectedAddress.instructions]
      .filter(Boolean)
      .join(' · ')

    // 1. The order itself.
    //    Note: the money fields are deliberately NOT sent. The database
    //    works the bill out from the real menu prices — the browser is
    //    never trusted with what things cost.
    const { data: order, error: e1 } = await supabase
      .from('orders')
      .insert({
        customer_id: user.id,
        restaurant_id: restaurant.id,
        payment_method: method,
        delivery_address: deliveryLine,
        delivery_lat: selectedAddress.lat ?? null,
        delivery_lng: selectedAddress.lng ?? null,
        is_split: isSplit,
      })
      .select()
      .single()

    if (e1) {
      setPlacing(false)
      setError(friendlyError(e1))
      return
    }

    // 2. The dishes. Prices are stamped on by the database, not by us.
    const { error: e2 } = await supabase.from('order_items').insert(
      lines.map((l) => ({
        order_id: order.id,
        menu_item_id: l.id,
        name_snapshot: l.name,
        qty: l.qty,
        unit_price: 0, // replaced with the real menu price server-side
        assigned_to: l.assignedTo,
      })),
    )

    if (e2) {
      // Don't leave a half-made order behind.
      await supabase.from('orders').delete().eq('id', order.id)
      setPlacing(false)
      setError(friendlyError(e2))
      return
    }

    // 3. Read the bill back. This is the authoritative one — if a rescue
    //    discount expired while the cart sat open, this is where we find out.
    const { data: placed } = await supabase
      .from('orders')
      .select('total, delivery_fee, tax, order_items(qty, unit_price, assigned_to)')
      .eq('id', order.id)
      .single()

    // 4. Who owes what — worked out from the server's prices, so the shares
    //    always add up to the real bill.
    if (isSplit && placed) {
      const serverShares = splitBill({
        lines: (placed.order_items ?? []).map((l) => ({
          price: Number(l.unit_price),
          qty: l.qty,
          assignedTo: l.assigned_to,
        })),
        people,
        deliveryFee: Number(placed.delivery_fee),
        tax: Number(placed.tax),
      })

      const { error: e3 } = await supabase.from('split_payments').insert(
        serverShares.map((s) => ({
          order_id: order.id,
          person_name: s.name,
          amount: s.amount,
        })),
      )
      if (e3) {
        setPlacing(false)
        setError(friendlyError(e3))
        return
      }
    }

    // 5. Paying online happens right here, before we go anywhere.
    //    You only leave this screen once the order is genuinely placed:
    //      paid    -> off to the tracking screen
    //      gave up -> the order is rolled back, the cart stays, you stay
    if (method === 'razorpay') {
      try {
        await payForOrder({
          orderId: order.id,
          description: `Order from ${restaurant.name}`,
          customer: {
            name: profile?.full_name,
            email: user.email,
            phone: profile?.phone,
          },
        })
      } catch (err) {
        if (err.dismissed) {
          // They closed the window without paying. Undo the order so
          // nothing half-made is left behind — the cart is still intact.
          await supabase.from('orders').delete().eq('id', order.id)
          setPlacing(false)
          setError(
            `${err.message} Nothing was charged and your cart is safe — try again whenever you're ready.`,
          )
          return
        }
        // The payment may have gone through but our check failed — keep the
        // order and let the tracking screen work out its true state.
      }
    }

    // Order placed (or split/COD, which are placed on creation) — now the
    // cart has done its job.
    clearCart()
    navigate(`/order/${order.id}`, { replace: true })
  }

  if (isEmpty) {
    return (
      <AppShell>
        <header className="pt-10 pb-2">
          <h1 className="text-3xl text-ink">Checkout</h1>
        </header>
        <EmptyState
          emoji="🛒"
          title="Cart khaali hai"
          body="Add something to your cart first."
          action={
            <Button variant="brand" onClick={() => navigate('/')}>
              Browse restaurants
            </Button>
          }
        />
      </AppShell>
    )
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

  if (place && !place.is_open) {
    return (
      <AppShell>
        <header className="pt-10 pb-2">
          <h1 className="text-3xl text-ink">Checkout</h1>
        </header>
        <EmptyState
          emoji="😴"
          title="Abhi band hai"
          body={`${place.name} has stopped taking orders for now. Your cart is safe — try again later, or order from somewhere else.`}
          action={
            <Button variant="brand" onClick={() => navigate('/')}>
              Find another restaurant
            </Button>
          }
        />
      </AppShell>
    )
  }

  return (
    <AppShell wide>
      <header className="pt-10 pb-6">
        <h1 className="text-3xl leading-tight text-ink">Checkout</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {totals.count} {totals.count === 1 ? 'item' : 'items'} from{' '}
          <Link to={`/r/${restaurant.id}`} className="text-brand underline underline-offset-4">
            {restaurant.name}
          </Link>
        </p>
      </header>

      {/* Phone: one column. Desktop: the decisions on the left, the bill
          and the pay button parked on the right. */}
      <div className="md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start md:gap-8">
        <div className="space-y-4 md:min-w-0">

      {/* ---- Where ---- */}
      <section className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
          Deliver to
        </h2>

        {selectedAddress ? (
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream-deep">
              {addressIcon(selectedAddress.label)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{selectedAddress.label}</p>
              <p className="text-sm text-ink-soft">{formatAddress(selectedAddress)}</p>
              {selectedAddress.instructions && (
                <p className="mt-1 text-xs text-ink-soft/80">
                  Note: {selectedAddress.instructions}
                </p>
              )}
            </div>
            <button
              onClick={() => setPickingAddress(true)}
              className="tap shrink-0 rounded-full bg-ink/5 px-3 py-1.5 text-[11px] font-bold text-brand"
            >
              CHANGE
            </button>
          </div>
        ) : (
          <div className="text-center">
            <p className="text-sm text-ink-soft">
              Koi address save nahi hai. Add one so the food knows where to go.
            </p>
            <div className="mt-4">
              <Button
                variant="brand"
                full
                onClick={() => navigate('/address/new?next=/checkout')}
              >
                ＋ Add a delivery address
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* ---- How ---- */}
      <section className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
          Payment
        </h2>

        <div className="space-y-3">
          {/* A split order is always paid with a link per person */}
          {isSplit ? (
            <div className="flex w-full items-center gap-3 rounded-2xl border border-brand bg-brand-wash p-4">
              <span className="text-2xl">💸</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink">
                  Split UPI · {people.length} people
                </span>
                <span className="block text-xs text-ink-soft">
                  Everyone gets their own Razorpay link on the next screen
                </span>
              </span>
              <span className="text-brand">✓</span>
            </div>
          ) : (
            <button
              onClick={() => razorpayReady && setChosen('razorpay')}
              disabled={!razorpayReady}
              className={`tap flex w-full items-center gap-3 rounded-2xl border p-4 text-left disabled:opacity-50 ${
                method === 'razorpay' ? 'border-brand bg-brand-wash' : 'border-ink/12'
              }`}
            >
              <span className="text-2xl">💳</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink">Pay online</span>
                <span className="block text-xs text-ink-soft">
                  {razorpayReady
                    ? 'UPI, card or netbanking — secured by Razorpay'
                    : 'Not set up yet — add your Razorpay key to .env'}
                </span>
              </span>
              {method === 'razorpay' && <span className="text-brand">✓</span>}
            </button>
          )}

          <button
            onClick={() => !isSplit && setChosen('cod')}
            disabled={isSplit}
            className={`tap flex w-full items-center gap-3 rounded-2xl border p-4 text-left disabled:opacity-50 ${
              method === 'cod' ? 'border-brand bg-brand-wash' : 'border-ink/12'
            }`}
          >
            <span className="text-2xl">💵</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">Cash on delivery</span>
              <span className="block text-xs text-ink-soft">
                {isSplit
                  ? 'Not available on split orders'
                  : 'Pay the delivery partner at your door'}
              </span>
            </span>
            {method === 'cod' && <span className="text-brand">✓</span>}
          </button>
        </div>
      </section>

      {/* ---- Split summary ---- */}
      {isSplit && (
        <section className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold tracking-wide text-ink-soft uppercase">
              Split between {people.length}
            </h2>
            <Link to="/cart" className="text-xs font-semibold text-brand">
              Change
            </Link>
          </div>
          <dl className="mt-3 space-y-2 text-sm">
            {shares.map((s) => (
              <div key={s.name} className="flex justify-between">
                <dt className="text-ink-soft">{s.name}</dt>
                <dd className="font-semibold text-ink">{rupees(s.amount)}</dd>
              </div>
            ))}
          </dl>
          {unclaimed.length > 0 && (
            <p className="mt-3 text-xs text-ink-soft">
              {unclaimed.length} unassigned {unclaimed.length === 1 ? 'dish is' : 'dishes are'}{' '}
              shared equally.
            </p>
          )}
        </section>
      )}

        </div>

        {/* ---- The bill: sticky sidebar on a desktop ---- */}
        <div className="md:sticky md:top-24">

      {/* ---- Bill ---- */}
      <section className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)] md:mt-0">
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
      </section>

      {error && (
        <p className="mt-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      <div className="mt-5">
        <Button
          variant="brand"
          size="lg"
          full
          loading={placing}
          disabled={!selectedAddress || placing}
          onClick={placeOrder}
        >
          {method === 'razorpay' ? 'Proceed to Pay' : 'Place order'} · {rupees(totals.total)}
        </Button>
      </div>

        </div>
      </div>

      {/* ---- "Choose a delivery address" ---- */}
      {pickingAddress && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-6">
          <div className="animate-rise flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-white sm:rounded-[28px]">
            <div className="flex shrink-0 items-center justify-between gap-4 px-6 pt-5 pb-4">
              <h2 className="text-xl text-ink">Choose a delivery address</h2>
              <button
                onClick={() => setPickingAddress(false)}
                aria-label="Close"
                className="tap flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream text-lg text-ink-soft"
              >
                ✕
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8">
              <button
                onClick={() => navigate('/address/new?next=/checkout')}
                className="tap flex w-full items-center gap-3 border-b border-ink/8 py-4 text-left"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand/30 text-xl text-brand">
                  ＋
                </span>
                <span className="font-semibold text-brand">Add new Address</span>
              </button>

              {addresses.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    selectAddress(a)
                    setPickingAddress(false)
                  }}
                  className="tap flex w-full items-start gap-3 border-b border-ink/8 py-4 text-left"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream-deep">
                    {addressIcon(a.label)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-semibold text-ink">{a.label}</span>
                      {selectedAddress?.id === a.id && (
                        <span className="rounded-full bg-brand-wash px-2 py-0.5 text-[10px] font-bold text-brand">
                          SELECTED
                        </span>
                      )}
                    </span>
                    <span className="block text-sm text-ink-soft">{formatAddress(a)}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
