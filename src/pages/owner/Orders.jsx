import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useOwner, LIVE_STATUSES } from '../../context/OwnerContext'
import { ORDER_FLOW } from '../../lib/config'
import { rupees } from '../../lib/money'
import { friendlyError } from '../../lib/validate'
import OwnerShell from '../../components/layout/OwnerShell'
import EmptyState from '../../components/ui/EmptyState'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'

/** "2 min ago", "3 hrs ago" — friendlier than a timestamp in a busy kitchen. */
function timeAgo(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? '' : 's'} ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

/** The step after this one, or null if the order is finished. */
function nextStep(status) {
  const at = ORDER_FLOW.findIndex((s) => s.value === status)
  return at === -1 || at === ORDER_FLOW.length - 1 ? null : ORDER_FLOW[at + 1]
}

const STATUS_STYLE = {
  placed: 'bg-amber text-ink',
  preparing: 'bg-brand text-white',
  out_for_delivery: 'bg-night text-amber',
  delivered: 'bg-brand-wash text-brand',
  cancelled: 'bg-ink/8 text-ink-soft',
}

function OrderCard({ order, onAdvance, onCancel, busy }) {
  const step = nextStep(order.status)
  const label =
    ORDER_FLOW.find((s) => s.value === order.status)?.label ??
    (order.status === 'cancelled' ? 'Cancelled' : order.status)

  const paidCount = order.split_payments?.filter((s) => s.is_paid).length ?? 0
  const splitCount = order.split_payments?.length ?? 0

  return (
    <article className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs text-ink-soft">#{order.id.slice(0, 8)}</p>
          <h3 className="mt-0.5 truncate text-lg text-ink">
            {order.customer?.full_name ?? 'Customer'}
          </h3>
          <p className="text-xs text-ink-soft">
            {timeAgo(order.created_at)}
            {order.customer?.phone && ` · ${order.customer.phone}`}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${STATUS_STYLE[order.status]}`}
        >
          {label}
        </span>
      </div>

      {/* What to cook */}
      <ul className="mt-4 space-y-1.5 border-t border-ink/8 pt-4 text-sm">
        {order.order_items.map((line) => (
          <li key={line.id} className="flex justify-between gap-3">
            <span className="min-w-0 text-ink">
              <span className="font-semibold">{line.qty}×</span> {line.name_snapshot}
              {line.assigned_to && (
                <span className="ml-1.5 text-xs text-ink-soft">({line.assigned_to})</span>
              )}
            </span>
            <span className="shrink-0 text-ink-soft">{rupees(line.unit_price * line.qty)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center justify-between border-t border-ink/8 pt-4">
        <span className="text-sm text-ink-soft">
          {order.payment_method === 'cod' ? '💵 Cash on delivery' : '📲 UPI'}
          {order.is_split && ` · split ${paidCount}/${splitCount} paid`}
        </span>
        <span className="text-base font-bold text-ink">{rupees(order.total)}</span>
      </div>

      {order.delivery_address && (
        <p className="mt-3 rounded-2xl bg-cream px-3 py-2 text-xs text-ink-soft">
          📍 {order.delivery_address}
        </p>
      )}

      {/* What the owner does next */}
      {step && (
        <div className="mt-4 flex gap-3">
          {order.status === 'placed' && (
            <Button variant="ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          )}
          <Button variant="brand" full loading={busy} onClick={() => onAdvance(step.value)}>
            {step.label === 'Delivered' ? 'Mark delivered' : `Mark ${step.label.toLowerCase()}`}
          </Button>
        </div>
      )}
    </article>
  )
}

/**
 * The incoming order queue.
 *
 * New orders arrive on their own — the live connection lives in OwnerContext,
 * and every change bumps a counter that this screen watches.
 */
export default function Orders() {
  const { restaurant, hasRestaurant, ordersVersion, liveCount } = useOwner()

  const [orders, setOrders] = useState([])
  const [tab, setTab] = useState('live')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const restaurantId = restaurant?.id

  useEffect(() => {
    if (!restaurantId) {
      setLoading(false)
      return
    }
    let active = true

    async function load() {
      const { data, error: e } = await supabase
        .from('orders')
        .select('*, order_items(*), split_payments(*), customer:profiles(full_name, phone)')
        .eq('restaurant_id', restaurantId)
        // An unpaid online order has not really been placed yet — the
        // kitchen only sees it once the payment lands.
        .or('payment_method.eq.cod,payment_status.eq.paid')
        .order('created_at', { ascending: false })

      if (!active) return
      if (e) setError(friendlyError(e))
      setOrders(data ?? [])
      setLoading(false)
    }

    load()
    return () => {
      active = false
    }
  }, [restaurantId, ordersVersion])

  const shown = useMemo(
    () =>
      tab === 'live'
        ? orders.filter((o) => LIVE_STATUSES.includes(o.status))
        : orders.filter((o) => !LIVE_STATUSES.includes(o.status)),
    [orders, tab],
  )

  async function setStatus(order, status) {
    setBusyId(order.id)
    setError('')

    const { data, error: e } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', order.id)
      .select('*, order_items(*), split_payments(*), customer:profiles(full_name, phone)')
      .single()

    setBusyId(null)
    if (e) return setError(friendlyError(e))
    setOrders((prev) => prev.map((o) => (o.id === data.id ? data : o)))
  }

  if (!hasRestaurant) {
    return (
      <OwnerShell>
        <header className="pt-10 pb-2">
          <h1 className="text-3xl text-ink">Orders</h1>
        </header>
        <EmptyState
          emoji="🏪"
          title="Pehle dukaan banao"
          body="Once your restaurant is live, orders land here."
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
      <header className="pt-10 pb-5">
        <h1 className="text-3xl leading-tight text-ink">Orders</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {liveCount > 0 ? `${liveCount} waiting on you` : 'Sab clear hai · nothing pending'}
        </p>
      </header>

      {/* Live / past */}
      <div className="mb-5 flex gap-2">
        {[
          ['live', 'Live'],
          ['past', 'Past'],
        ].map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={`tap rounded-full px-4 py-2 text-sm font-semibold ${
              tab === value ? 'bg-brand text-white' : 'border border-ink/12 bg-white text-ink-soft'
            }`}
          >
            {label}
            {value === 'live' && liveCount > 0 && ` · ${liveCount}`}
          </button>
        ))}
      </div>

      {error && (
        <p className="mb-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          emoji={tab === 'live' ? '🧾' : '📦'}
          title={tab === 'live' ? 'Koi order nahi' : 'Nothing here yet'}
          body={
            tab === 'live'
              ? 'New orders pop up here on their own — no need to refresh.'
              : 'Delivered and cancelled orders are kept here.'
          }
        />
      ) : (
        <div className="space-y-4">
          {shown.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              busy={busyId === order.id}
              onAdvance={(status) => setStatus(order, status)}
              onCancel={() => setStatus(order, 'cancelled')}
            />
          ))}
        </div>
      )}
    </OwnerShell>
  )
}
