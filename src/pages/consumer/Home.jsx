import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useLocationCity } from '../../context/LocationContext'
import { isRescueActive } from '../../lib/rescue'
import { distanceKm, sameCity } from '../../lib/geo'
import AppShell from '../../components/layout/AppShell'
import LocationBar from '../../components/layout/LocationBar'
import RestaurantCard from '../../components/restaurant/RestaurantCard'
import EmptyState from '../../components/ui/EmptyState'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'

/**
 * The customer's home feed.
 *
 * It only ever shows restaurants in the SAME CITY as the user — that is the
 * whole point of the location bar at the top. Within the city, the closest
 * ones come first when we know where the user is standing.
 */
export default function Home() {
  const { profile } = useAuth()
  const { city, coords, hasLocation } = useLocationCity()

  const [restaurants, setRestaurants] = useState([])
  const [dishes, setDishes] = useState([])
  const [query, setQuery] = useState('')
  const [cuisine, setCuisine] = useState('All')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function load() {
      // Everything a logged-in customer is allowed to see. We filter down to
      // their city in the browser, so switching city feels instant.
      const [{ data: places, error: e1 }, { data: menu, error: e2 }] = await Promise.all([
        supabase.from('restaurants').select('*').order('name'),
        supabase
          .from('menu_items')
          .select('id, name, restaurant_id, is_available, is_rescue_deal, rescue_active_from'),
      ])

      if (!active) return

      if (e1 || e2) {
        setError((e1 ?? e2).message)
        setLoading(false)
        return
      }

      setRestaurants(places ?? [])
      setDishes(menu ?? [])
      setLoading(false)
    }

    load()
    return () => {
      active = false
    }
  }, [])

  /** Only this city's restaurants, with their distance worked out. */
  const inCity = useMemo(() => {
    if (!city) return []
    return restaurants
      .filter((r) => sameCity(r.city, city))
      .map((r) => ({
        ...r,
        distance: coords && r.lat != null ? distanceKm(coords, { lat: r.lat, lng: r.lng }) : null,
      }))
  }, [restaurants, city, coords])

  /** How many rescue deals are live right now, per restaurant. */
  const rescueCounts = useMemo(() => {
    const counts = {}
    for (const d of dishes) {
      if (d.is_available && d.is_rescue_deal && isRescueActive(d)) {
        counts[d.restaurant_id] = (counts[d.restaurant_id] ?? 0) + 1
      }
    }
    return counts
  }, [dishes])

  /** The chips above the feed: every cuisine actually served in this city. */
  const cuisines = useMemo(() => {
    const set = new Set(inCity.map((r) => r.cuisine).filter(Boolean))
    return ['All', ...[...set].sort()]
  }, [inCity])

  /** Search matches a restaurant's own details OR the name of a dish it sells. */
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()

    const matchingByDish = new Set(
      q ? dishes.filter((d) => d.name.toLowerCase().includes(q)).map((d) => d.restaurant_id) : [],
    )

    return inCity
      .filter((r) => cuisine === 'All' || r.cuisine === cuisine)
      .filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          (r.cuisine ?? '').toLowerCase().includes(q) ||
          (r.description ?? '').toLowerCase().includes(q) ||
          matchingByDish.has(r.id),
      )
      .sort((a, b) => {
        // Open restaurants first, then nearest, then alphabetical.
        if (a.is_open !== b.is_open) return Number(b.is_open) - Number(a.is_open)
        if (a.distance != null && b.distance != null) return a.distance - b.distance
        return a.name.localeCompare(b.name)
      })
  }, [inCity, dishes, query, cuisine])

  const totalRescue = Object.entries(rescueCounts)
    .filter(([id]) => inCity.some((r) => r.id === id))
    .reduce((sum, [, n]) => sum + n, 0)

  const firstName = profile?.full_name?.split(' ')[0]

  return (
    <AppShell wide>
      {/* Location bar — Swiggy's address strip. Phones only: on desktop it
          lives in the top navigation instead. */}
      <div className="sticky top-0 z-30 -mx-5 border-b border-ink/8 bg-cream/95 px-5 backdrop-blur-md md:hidden">
        <LocationBar />
      </div>

      <header className="pt-6 pb-6 md:pt-10">
        <h1 className="text-4xl leading-tight text-ink md:text-5xl">
          {firstName ? `Kya khaana hai, ${firstName}?` : 'Aaj kya khaana hai?'}
        </h1>
        <p className="mt-2 text-[15px] text-ink-soft">Order karo, paisa bachao, khaana bachao.</p>
      </header>

      {/* Search */}
      <div className="relative mb-5 md:max-w-2xl">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-ink-soft"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" strokeLinecap="round" />
        </svg>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search restaurants or dishes…"
          className="w-full rounded-full border border-ink/10 bg-white py-3.5 pr-4 pl-12 text-[15px] shadow-[var(--shadow-soft)] placeholder:text-ink-soft/60 focus:border-brand focus:outline-none"
        />
      </div>

      {/* The two things the big apps don't do — side by side on a desktop */}
      {!query && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          {totalRescue > 0 && (
            <Link
              to="/rescue"
              className="tap block overflow-hidden rounded-[20px] bg-night p-5 text-white shadow-[var(--shadow-lift)]"
            >
              <div className="flex items-center gap-4">
                <span className="text-3xl">🌙</span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg text-amber">Rescue Deals</h2>
                  <p className="text-sm text-white/70">
                    Bachao khana, bachao paisa · {totalRescue} live now
                  </p>
                </div>
                <span className="text-xl text-amber">→</span>
              </div>
            </Link>
          )}

          <Link
            to="/budget"
            className="tap block overflow-hidden rounded-[20px] bg-brand-wash p-5 shadow-[var(--shadow-soft)]"
          >
            <div className="flex items-center gap-4">
              <span className="text-3xl">🎯</span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg text-brand">Reverse Order</h2>
                <p className="text-sm text-ink-soft">Budget batao, khaana hum dhoondh lenge</p>
              </div>
              <span className="text-xl text-brand">→</span>
            </div>
          </Link>
        </div>
      )}

      {/* Cuisine chips */}
      {cuisines.length > 2 && (
        <div className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5">
          {cuisines.map((c) => (
            <button
              key={c}
              onClick={() => setCuisine(c)}
              className={`tap shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                c === cuisine ? 'bg-brand text-white' : 'border border-ink/12 bg-white text-ink-soft'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {/* The feed */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : error ? (
        <EmptyState emoji="⚠️" title="Could not load restaurants" body={error} />
      ) : !hasLocation ? (
        <EmptyState
          emoji="📍"
          title="Location set karo"
          body="Tell us where you are and we'll show you what's open around you."
          action={
            <Link to="/location">
              <Button variant="brand" size="lg">
                Select your location
              </Button>
            </Link>
          }
        />
      ) : shown.length === 0 ? (
        <EmptyState
          emoji={query ? '🔍' : '🏙️'}
          title={query ? 'Kuch nahi mila' : `Nothing in ${city} yet`}
          body={
            query
              ? `Nothing matched “${query}” in ${city}. Try a different search.`
              : `No restaurant has signed up in ${city} so far. Tap the location bar to try a nearby city.`
          }
        />
      ) : (
        <>
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
            {query
              ? `${shown.length} result${shown.length === 1 ? '' : 's'}`
              : `${shown.length} in ${city}`}
          </h2>
          {/* One column in the hand, a grid on the desk */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((r, i) => (
              <div key={r.id} className="animate-rise" style={{ animationDelay: `${i * 45}ms` }}>
                <RestaurantCard restaurant={r} rescueCount={rescueCounts[r.id] ?? 0} />
              </div>
            ))}
          </div>
        </>
      )}
    </AppShell>
  )
}
