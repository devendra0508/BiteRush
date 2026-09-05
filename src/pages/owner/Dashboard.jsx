import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useOwner } from '../../context/OwnerContext'
import { isRescueActive } from '../../lib/rescue'
import { rupees } from '../../lib/money'
import { friendlyError } from '../../lib/validate'
import OwnerShell from '../../components/layout/OwnerShell'
import EmptyState from '../../components/ui/EmptyState'
import Button from '../../components/ui/Button'
import Spinner from '../../components/ui/Spinner'
import Toggle from '../../components/ui/Toggle'

/** Midnight this morning, as an ISO string — the cut-off for "today". */
function startOfToday() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

function Stat({ label, value, sub, tone = 'plain' }) {
  const tones = {
    plain: 'bg-white text-ink',
    brand: 'bg-brand text-white',
    amber: 'bg-amber text-ink',
  }
  return (
    <div className={`rounded-[20px] p-4 shadow-[var(--shadow-soft)] ${tones[tone]}`}>
      <p className={`text-xs font-semibold ${tone === 'plain' ? 'text-ink-soft' : 'opacity-80'}`}>
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {sub && <p className={`mt-0.5 text-xs ${tone === 'plain' ? 'text-ink-soft' : 'opacity-80'}`}>{sub}</p>}
    </div>
  )
}

/**
 * The owner's home screen: is the shop open, what happened today, and
 * shortcuts into the menu and the order queue.
 */
export default function OwnerDashboard() {
  const { profile, signOut } = useAuth()
  const { restaurant, hasRestaurant, patchRestaurant, ordersVersion, liveCount } = useOwner()

  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(false)
  const [error, setError] = useState('')

  const restaurantId = restaurant?.id

  useEffect(() => {
    if (!restaurantId) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)

    async function load() {
      const [{ data: todays, error: e1 }, { data: dishes, error: e2 }] = await Promise.all([
        supabase
          .from('orders')
          .select('status, total')
          .eq('restaurant_id', restaurantId)
          .gte('created_at', startOfToday())
          // Unpaid online orders have not truly arrived yet.
          .or('payment_method.eq.cod,payment_status.eq.paid'),
        supabase
          .from('menu_items')
          .select('is_available, is_rescue_deal, rescue_active_from')
          .eq('restaurant_id', restaurantId),
      ])

      if (!active) return
      if (e1 || e2) {
        setError(friendlyError(e1 ?? e2))
        setLoading(false)
        return
      }

      const earning = (todays ?? [])
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + Number(o.total), 0)

      setStats({
        orders: (todays ?? []).length,
        earning,
        dishes: (dishes ?? []).length,
        soldOut: (dishes ?? []).filter((d) => !d.is_available).length,
        rescueLive: (dishes ?? []).filter((d) => d.is_available && isRescueActive(d)).length,
      })
      setLoading(false)
    }

    load()
    return () => {
      active = false
    }
  }, [restaurantId, ordersVersion])

  async function toggleOpen(next) {
    setToggling(true)
    setError('')
    try {
      await patchRestaurant({ is_open: next })
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setToggling(false)
    }
  }

  const firstName = profile?.full_name?.split(' ')[0] ?? 'chef'

  // ---- Nothing set up yet ----
  if (!hasRestaurant) {
    return (
      <OwnerShell>
        <header className="pt-10 pb-2">
          <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">
            Bite-Rush · Partner
          </p>
          <h1 className="mt-2 text-4xl leading-tight text-ink">Namaste, {firstName} 🧑‍🍳</h1>
        </header>
        <EmptyState
          emoji="🏪"
          title="Dukaan set karo"
          body="Add your restaurant — name, photo and where you are on the map — and customers can start ordering."
          action={
            <div className="flex w-full flex-col gap-3">
              <Link to="/owner/restaurant">
                <Button variant="brand" size="lg" full>
                  Create my restaurant
                </Button>
              </Link>
              <Link to="/owner/import">
                <Button variant="ghost" full>
                  📋 Quick Import instead
                </Button>
              </Link>
            </div>
          }
        />
        <div className="mt-2">
          <Button variant="ghost" full onClick={signOut}>
            Log out
          </Button>
        </div>
      </OwnerShell>
    )
  }

  return (
    <OwnerShell>
      <header className="pt-10 pb-6">
        <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">
          Bite-Rush · Partner
        </p>
        <h1 className="mt-2 text-4xl leading-tight text-ink">Namaste, {firstName} 🧑‍🍳</h1>
        <p className="mt-2 text-[15px] text-ink-soft">{restaurant.name}</p>
      </header>

      {error && (
        <p className="mb-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      {/* Open / closed — the switch that matters most */}
      <div
        className={`rounded-[20px] p-5 shadow-[var(--shadow-soft)] ${
          restaurant.is_open ? 'bg-brand-wash' : 'bg-white'
        }`}
      >
        <Toggle
          checked={restaurant.is_open}
          disabled={toggling}
          onChange={toggleOpen}
          label={restaurant.is_open ? 'Khula hai · Taking orders' : 'Band hai · Closed'}
          hint={
            restaurant.is_open
              ? 'Customers can order from you right now.'
              : 'You still show up in the app, marked closed.'
          }
        />
      </div>

      {/* Today at a glance */}
      <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
        Aaj ka hisaab · Today
      </h2>

      {loading || !stats ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Orders today" value={stats.orders} />
          <Stat label="Earnings today" value={rupees(stats.earning)} tone="brand" />
          <Stat
            label="Needs attention"
            value={liveCount}
            sub={liveCount ? 'Waiting on you' : 'All caught up'}
            tone={liveCount ? 'amber' : 'plain'}
          />
          <Stat
            label="On the menu"
            value={stats.dishes}
            sub={stats.soldOut ? `${stats.soldOut} sold out` : 'All available'}
          />
        </div>
      )}

      {/* Rescue deals — the reason this app exists */}
      {!loading && stats && (
        <div className="mt-4 rounded-[20px] bg-night p-5 text-white shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-4">
            <span className="text-3xl">🌙</span>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg text-amber">
                {stats.rescueLive > 0
                  ? `${stats.rescueLive} rescue ${stats.rescueLive === 1 ? 'deal' : 'deals'} live`
                  : 'No rescue deals live'}
              </h3>
              <p className="text-sm text-white/70">
                {stats.rescueLive > 0
                  ? 'Bach raha khaana bik raha hai.'
                  : 'Discount tonight’s leftovers instead of binning them.'}
              </p>
            </div>
          </div>
          <Link to="/owner/menu" className="tap mt-4 block">
            <span className="block rounded-full bg-amber py-2.5 text-center text-sm font-bold text-night">
              {stats.rescueLive > 0 ? 'Manage deals' : 'Set up a deal'}
            </span>
          </Link>
        </div>
      )}

      {/* Shortcuts */}
      <div className="mt-4 space-y-3">
        <Link
          to="/owner/orders"
          className="tap flex items-center justify-between rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]"
        >
          <span>
            <span className="block font-semibold text-ink">Incoming orders 🧾</span>
            <span className="block text-xs text-ink-soft">
              {liveCount ? `${liveCount} to cook and send` : 'Nothing pending right now'}
            </span>
          </span>
          <span className="text-xl text-brand">→</span>
        </Link>

        <Link
          to="/owner/menu"
          className="tap flex items-center justify-between rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]"
        >
          <span>
            <span className="block font-semibold text-ink">Menu manager 🍛</span>
            <span className="block text-xs text-ink-soft">Add dishes, prices and photos</span>
          </span>
          <span className="text-xl text-brand">→</span>
        </Link>

        <Link
          to="/owner/restaurant"
          className="tap flex items-center justify-between rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]"
        >
          <span>
            <span className="block font-semibold text-ink">Restaurant details 🏪</span>
            <span className="block text-xs text-ink-soft">Name, photo, address and map pin</span>
          </span>
          <span className="text-xl text-brand">→</span>
        </Link>

        <Link
          to="/owner/import"
          className="tap flex items-center justify-between rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]"
        >
          <span>
            <span className="block font-semibold text-ink">Quick Import 📋</span>
            <span className="block text-xs text-ink-soft">
              Paste a Swiggy link, or upload your whole menu as a file
            </span>
          </span>
          <span className="text-xl text-brand">→</span>
        </Link>
      </div>

      <div className="mt-6 flex gap-3">
        <Link to={`/r/${restaurant.id}`} className="flex-1">
          <Button variant="ghost" full>
            View as customer
          </Button>
        </Link>
        <Button variant="ghost" onClick={signOut}>
          Log out
        </Button>
      </div>
    </OwnerShell>
  )
}
