import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { ORDER_FLOW, PAYMENT_WINDOW_MIN, TAX_PCT } from '../../lib/config'
import { rupees } from '../../lib/money'
import { orderRef } from '../../lib/order'
import { friendlyError } from '../../lib/validate'
import {
  createSplitLinks,
  expireUnpaidOrder,
  payForOrder,
  syncSplitPayments,
} from '../../lib/razorpay'
import AppShell from '../../components/layout/AppShell'
import StatusTrail from '../../components/order/StatusTrail'
import EmptyState from '../../components/ui/EmptyState'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'

/**
 * Live order tracking.
 *
 * The status comes straight from the kitchen — when the owner taps
 * "Mark preparing" on their dashboard, this screen updates by itself.
 * Split orders also show one Razorpay payment link per person here.
 */
export default function OrderTracking() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, profile } = useAuth()

  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [paying, setPaying] = useState(false)
  const [splitBusy, setSplitBusy] = useState(false)
  const [copied, setCopied] = useState(null)

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('orders')
      .select('*, order_items(*), split_payments(*), restaurants(id, name, address)')
      .eq('id', id)
      .maybeSingle()

    if (e) setError(friendlyError(e))
    setOrder(data ?? null)
    setLoading(false)
  }, [id])

  useEffect(() => {
    load()

    // Listen for the kitchen moving the order along, and for friends' payments.
    const channel = supabase
      .channel(`order-${id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` },
        load,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'split_payments', filter: `order_id=eq.${id}` },
        load,
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [id, load])

  /**
   * Split orders: make sure everyone has a payment link the first time this
   * screen opens, then check who has paid — including every time the customer
   * comes back to the tab after sending links to their friends.
   */
  useEffect(() => {
    if (!order?.is_split || order.status === 'cancelled') return
    let active = true

    async function prepare() {
      setSplitBusy(true)
      try {
        const needsLinks = (order.split_payments ?? []).some((s) => !s.razorpay_link_url)
        if (needsLinks) await createSplitLinks(order.id)
        await syncSplitPayments(order.id)
        if (active) await load()
      } catch (err) {
        if (active) setError(friendlyError(err))
      } finally {
        if (active) setSplitBusy(false)
      }
    }

    prepare()

    const onFocus = () => syncSplitPayments(order.id).then(load).catch(() => {})
    window.addEventListener('focus', onFocus)
    return () => {
      active = false
      window.removeEventListener('focus', onFocus)
    }
    // Only re-run when the order changes identity, not on every reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.is_split])

  /**
   * Unpaid online orders do not wait forever. When the deadline passes the
   * server cancels the order — this effect asks it to check, right on time,
   * so the screen flips to "cancelled" without anyone refreshing.
   */
  useEffect(() => {
    if (!order || order.status !== 'placed') return
    if (order.payment_method === 'cod' || order.payment_status === 'paid') return
    let active = true

    const deadline = new Date(order.created_at).getTime() + PAYMENT_WINDOW_MIN * 60 * 1000
    const check = () =>
      expireUnpaidOrder(order.id)
        .then((r) => {
          if (active && r.status === 'cancelled') load()
        })
        .catch(() => {})

    if (Date.now() >= deadline) {
      check()
      return () => {
        active = false
      }
    }
    const timer = setTimeout(check, deadline - Date.now() + 1500)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [order?.id, order?.status, order?.payment_status, order?.payment_method, order?.created_at, load]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Open the Razorpay window for an order that has not been paid yet. */
  async function payNow() {
    if (paying) return
    setPaying(true)
    setError('')
    try {
      await payForOrder({
        orderId: order.id,
        description: `Order from ${order.restaurants?.name ?? 'Bite-Rush'}`,
        customer: { name: profile?.full_name, email: user?.email, phone: profile?.phone },
      })
      await load()
    } catch (err) {
      // Closing the window is not an error worth shouting about.
      if (!err.dismissed) setError(friendlyError(err))
    } finally {
      setPaying(false)
    }
  }

  /** Ask Razorpay who has paid their share, then reload. */
  const refreshSplits = useCallback(async () => {
    setSplitBusy(true)
    try {
      await syncSplitPayments(id)
      await load()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setSplitBusy(false)
    }
  }, [id, load])

  async function copyLink(row) {
    try {
      await navigator.clipboard.writeText(row.razorpay_link_url)
      setCopied(row.id)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      setError('Could not copy. Long-press the Pay button to copy the link instead.')
    }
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

  if (!order) {
    return (
      <AppShell>
        <EmptyState
          emoji="🤷"
          title="Order nahi mila"
          body={error || 'This order does not exist, or it belongs to someone else.'}
          action={
            <Button variant="brand" onClick={() => navigate('/')}>
              Back to home
            </Button>
          }
        />
      </AppShell>
    )
  }

  const cancelled = order.status === 'cancelled'
  const delivered = order.status === 'delivered'
  // Cash orders are "placed" straight away; online ones only once paid.
  const paymentPending = order.payment_method !== 'cod' && order.payment_status !== 'paid'

  // Minutes left before an unpaid order cancels itself.
  const payMinsLeft = Math.max(
    0,
    Math.ceil(
      (new Date(order.created_at).getTime() + PAYMENT_WINDOW_MIN * 60 * 1000 - Date.now()) /
        60000,
    ),
  )

  // Was this cancellation caused by the payment never arriving?
  const cancelledUnpaid = cancelled && paymentPending
  const splits = [...(order.split_payments ?? [])].sort((a, b) =>
    a.person_name.localeCompare(b.person_name),
  )
  const paidCount = splits.filter((s) => s.is_paid).length
  const allSplitsPaid = splits.length > 0 && paidCount === splits.length
  const splitPaidAmount = splits
    .filter((s) => s.is_paid)
    .reduce((sum, s) => sum + Number(s.amount), 0)

  return (
    <AppShell>
      <header className="pt-10 pb-6">
        <p className="font-mono text-xs text-ink-soft">{orderRef(order.id)}</p>
        <h1 className="mt-1 text-3xl leading-tight text-ink">
          {cancelled
            ? 'Order cancelled'
            : delivered
              ? 'Khaana pahunch gaya 🎉'
              : paymentPending
                ? 'Bas payment baaki hai 💳'
                : 'Order placed! Khaana aa raha hai…'}
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          from{' '}
          <Link
            to={`/r/${order.restaurants?.id}`}
            className="text-brand underline underline-offset-4"
          >
            {order.restaurants?.name ?? 'the restaurant'}
          </Link>
        </p>
      </header>

      {/* Where it has got to.
          Before payment there is nothing to track — the kitchen has not been
          told yet — so the trail only appears once the money is in. */}
      <section className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
        {cancelled ? (
          <div className="flex items-center gap-3">
            <span className="text-2xl">🚫</span>
            <p className="text-sm text-ink-soft">
              {cancelledUnpaid
                ? 'Payment nahi aaya, so this order cancelled itself. Nothing was charged — order afresh whenever you like.'
                : 'This order was cancelled. Nothing has been charged to you.'}
            </p>
          </div>
        ) : paymentPending ? (
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber/15 text-lg">
              ⏳
            </span>
            <p className="text-sm text-ink-soft">
              Your order reaches the kitchen{' '}
              <strong className="text-ink">as soon as the payment is done</strong>
              {order.is_split ? ' — sabka hissa aane do.' : '.'}{' '}
              {payMinsLeft > 0 && (
                <span className="font-semibold text-danger">
                  {payMinsLeft} min left, phir order cancel.
                </span>
              )}
            </p>
          </div>
        ) : (
          <StatusTrail status={order.status} />
        )}
      </section>

      {error && (
        <p className="mt-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      {/* ---- Paying online ---- */}
      {order.payment_method === 'razorpay' && !cancelled && (
        <section className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
          {order.payment_status === 'paid' ? (
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-wash text-lg">
                ✅
              </span>
              <div>
                <p className="font-semibold text-ink">Paid online</p>
                <p className="text-xs text-ink-soft">
                  {rupees(order.total)} received · Razorpay
                </p>
              </div>
            </div>
          ) : (
            <>
              <h2 className="text-lg text-ink">
                {order.payment_status === 'failed' ? 'Payment nahi hua' : 'Payment pending'}
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                {order.payment_status === 'failed'
                  ? 'That payment did not go through. Nothing was charged — try again.'
                  : 'Your order is placed. Pay now so the kitchen can start.'}
              </p>
              <div className="mt-4">
                <Button variant="brand" size="lg" full loading={paying} onClick={payNow}>
                  Pay {rupees(order.total)}
                </Button>
              </div>
            </>
          )}
        </section>
      )}

      {/* ---- Split Cart: one Razorpay link per person ---- */}
      {order.is_split && !cancelled && (
        <section className="mt-4 overflow-hidden rounded-[20px] bg-night text-white shadow-[var(--shadow-soft)]">
          {allSplitsPaid ? (
            /* ---- Everyone has paid: the settled state ---- */
            <div className="p-5">
              <div className="flex items-center gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-2xl">
                  🤝
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg text-white">Hisaab barabar!</h2>
                  <p className="text-sm text-white/70">
                    All {splits.length} shares paid · order sent to the kitchen 🧑‍🍳
                  </p>
                </div>
              </div>

              {/* The receipt, kept for the record */}
              <div className="mt-4 space-y-2 rounded-2xl bg-night-soft/60 p-4">
                {splits.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-brand-soft">✓</span>
                      <span className="truncate text-white/80">{s.person_name}</span>
                    </span>
                    <span className="shrink-0 text-white/60">{rupees(s.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* ---- Still collecting ---- */
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg text-amber">Split the bill 💸</h2>
                  <p className="mt-1 text-sm text-white/70">
                    Everyone pays only their own share
                  </p>
                </div>
                <button
                  onClick={refreshSplits}
                  disabled={splitBusy}
                  aria-label="Check who has paid"
                  className="tap flex shrink-0 items-center gap-1.5 rounded-full border border-night-line px-3 py-1.5 text-[11px] font-bold text-white/80"
                >
                  <span className={splitBusy ? 'inline-block animate-spin' : ''}>↻</span>
                  {splitBusy ? 'Checking' : 'Refresh'}
                </button>
              </div>

              {/* Progress: how much of the bill is in */}
              <div className="mt-4">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold text-white/80">
                    {paidCount} of {splits.length} paid
                  </span>
                  <span className="text-white/60">
                    {rupees(splitPaidAmount)} of {rupees(order.total)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-night-soft">
                  <div
                    className="h-full rounded-full bg-amber transition-all duration-500"
                    style={{ width: `${(paidCount / Math.max(splits.length, 1)) * 100}%` }}
                  />
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {splits.map((s) => (
                  <div
                    key={s.id}
                    className={`rounded-2xl p-4 transition-opacity ${
                      s.is_paid ? 'bg-night-soft/40' : 'bg-night-soft'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {/* Initial in a circle — green tick once they have paid */}
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                          s.is_paid ? 'bg-brand text-white' : 'bg-night-line text-amber'
                        }`}
                      >
                        {s.is_paid ? '✓' : s.person_name.charAt(0).toUpperCase()}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-white">{s.person_name}</p>
                        <p className={`text-xs ${s.is_paid ? 'text-brand-soft' : 'text-white/60'}`}>
                          {s.is_paid ? 'Paid ✓' : 'Waiting…'}
                        </p>
                      </div>

                      <p
                        className={`shrink-0 font-bold ${
                          s.is_paid ? 'text-white/40 line-through' : 'text-amber'
                        }`}
                      >
                        {rupees(s.amount)}
                      </p>
                    </div>

                    {!s.is_paid && s.razorpay_link_url && (
                      <div className="mt-3 flex gap-2">
                        <a
                          href={s.razorpay_link_url}
                          target="_blank"
                          rel="noreferrer"
                          className="tap flex-1 rounded-full bg-amber py-2.5 text-center text-sm font-bold text-night"
                        >
                          Pay {rupees(s.amount)}
                        </a>
                        <button
                          onClick={() => copyLink(s)}
                          className={`tap rounded-full border px-4 text-xs font-bold ${
                            copied === s.id
                              ? 'border-brand-soft text-brand-soft'
                              : 'border-night-line text-white/80'
                          }`}
                        >
                          {copied === s.id ? 'Copied ✓' : 'Copy link'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <p className="mt-4 text-xs text-white/50">
                WhatsApp each person their link — rows turn green as they pay. The order
                goes to the kitchen once the last share is in.
              </p>
            </div>
          )}
        </section>
      )}

      {order.payment_method === 'cod' && !cancelled && (
        <p className="mt-4 rounded-[20px] bg-white p-5 text-sm text-ink-soft shadow-[var(--shadow-soft)]">
          💵 <strong className="text-ink">Cash on delivery</strong> — keep{' '}
          {rupees(order.total)} ready for the delivery partner.
        </p>
      )}

      {/* ---- What is coming ---- */}
      <section className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
          Your order
        </h2>
        <ul className="space-y-2 text-sm">
          {order.order_items.map((line) => (
            <li key={line.id} className="flex justify-between gap-3">
              <span className="min-w-0 text-ink">
                <span className="font-semibold">{line.qty}×</span> {line.name_snapshot}
                {line.assigned_to && (
                  <span className="ml-1.5 text-xs text-ink-soft">({line.assigned_to})</span>
                )}
              </span>
              <span className="shrink-0 text-ink-soft">
                {rupees(line.unit_price * line.qty)}
              </span>
            </li>
          ))}
        </ul>

        <dl className="mt-4 space-y-2 border-t border-ink/8 pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Item total</dt>
            <dd className="text-ink">{rupees(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Delivery fee</dt>
            <dd className="text-ink">{rupees(order.delivery_fee)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Taxes ({TAX_PCT}%)</dt>
            <dd className="text-ink">{rupees(order.tax)}</dd>
          </div>
          <div className="mt-2 flex justify-between border-t border-ink/8 pt-3 text-base font-bold">
            <dt className="text-ink">Total</dt>
            <dd className="text-ink">{rupees(order.total)}</dd>
          </div>
        </dl>
      </section>

      {order.delivery_address && (
        <section className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-ink-soft uppercase">
            Delivering to
          </h2>
          <p className="text-sm text-ink">📍 {order.delivery_address}</p>
        </section>
      )}

      <div className="mt-5 flex gap-3">
        <Link to="/" className="flex-1">
          <Button variant="ghost" full>
            Order something else
          </Button>
        </Link>
      </div>

      {!cancelled && !delivered && (
        <p className="mt-4 text-center text-xs text-ink-soft">
          This page updates by itself — no need to refresh. Status:{' '}
          {ORDER_FLOW.find((s) => s.value === order.status)?.hint}
        </p>
      )}
    </AppShell>
  )
}
