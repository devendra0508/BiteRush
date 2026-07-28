import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/validate'
import { useAuth } from './AuthContext'
import { FullPageSpinner } from '../components/ui/Spinner'

/**
 * Holds the restaurant the owner is currently managing.
 *
 * Most owners have exactly one, but nothing stops them from running a few —
 * so we load them all and keep the chosen one here, remembered between
 * visits. Every owner screen reads from this instead of fetching its own copy.
 *
 * It also keeps one live connection open for new orders, so the badge on the
 * Orders tab updates the moment a customer checks out, on whichever screen
 * the owner happens to be looking at.
 */
const OwnerContext = createContext(null)

const ACTIVE_KEY = 'reverse.owner.activeRestaurant'

/** Orders that still need the kitchen to do something. */
export const LIVE_STATUSES = ['placed', 'preparing', 'out_for_delivery']

/** Layout route: loads the restaurants, then renders the owner screen inside. */
export function OwnerProvider() {
  const { user } = useAuth()

  const [restaurants, setRestaurants] = useState([])
  const [activeId, setActiveId] = useState(() => localStorage.getItem(ACTIVE_KEY))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Bumped whenever an order for this restaurant changes, so screens showing
  // orders know to reload without each one opening its own connection.
  const [ordersVersion, setOrdersVersion] = useState(0)
  const [liveCount, setLiveCount] = useState(0)

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('restaurants')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at')

    if (e) setError(friendlyError(e))
    setRestaurants(data ?? [])
    setLoading(false)
    return data ?? []
  }, [user.id])

  useEffect(() => {
    let active = true
    load().then((rows) => {
      if (!active) return
      // If the remembered restaurant is gone, fall back to the first one.
      setActiveId((prev) => (rows.some((r) => r.id === prev) ? prev : (rows[0]?.id ?? null)))
    })
    return () => {
      active = false
    }
  }, [load])

  useEffect(() => {
    if (activeId) localStorage.setItem(ACTIVE_KEY, activeId)
  }, [activeId])

  // ---- Live orders: count now, then listen for changes ----
  useEffect(() => {
    if (!activeId) {
      setLiveCount(0)
      return
    }
    let active = true

    async function countLive() {
      const { count } = await supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('restaurant_id', activeId)
        .in('status', LIVE_STATUSES)
        // Online orders only reach the kitchen once the money is in.
        .or('payment_method.eq.cod,payment_status.eq.paid')
      if (active) setLiveCount(count ?? 0)
    }

    countLive()

    const channel = supabase
      .channel(`owner-orders-${activeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `restaurant_id=eq.${activeId}`,
        },
        () => {
          countLive()
          setOrdersVersion((v) => v + 1)
        },
      )
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [activeId])

  const restaurant = restaurants.find((r) => r.id === activeId) ?? null

  /** Update the active restaurant's row and keep the local copy in step. */
  async function patchRestaurant(patch) {
    const { data, error: e } = await supabase
      .from('restaurants')
      .update(patch)
      .eq('id', restaurant.id)
      .select()
      .single()

    if (e) throw new Error(e.message)
    setRestaurants((prev) => prev.map((r) => (r.id === data.id ? data : r)))
    return data
  }

  const value = {
    restaurants,
    restaurant,
    activeId,
    setActiveId,
    hasRestaurant: Boolean(restaurant),
    loading,
    error,
    refresh: load,
    patchRestaurant,
    ordersVersion,
    liveCount,
    /** Called after a brand new restaurant is created, to select it. */
    adopt(row) {
      setRestaurants((prev) => [...prev.filter((r) => r.id !== row.id), row])
      setActiveId(row.id)
    },
  }

  if (loading) return <FullPageSpinner label="Dukaan khul rahi hai…" />

  return (
    <OwnerContext.Provider value={value}>
      <Outlet />
    </OwnerContext.Provider>
  )
}

export function useOwner() {
  const ctx = useContext(OwnerContext)
  if (!ctx) throw new Error('useOwner must be used inside <OwnerProvider>')
  return ctx
}
