import { useEffect, useState } from 'react'
import { searchPlaces } from '../../lib/geo'

/**
 * A search box that suggests real places as you type.
 *
 * Used in two spots: on the "Select Your Location" screen to choose where you
 * are, and inside the map sheet to fly the pin somewhere without scrolling
 * the map by hand.
 *
 * `onPick` receives { title, subtitle, full, city, lat, lng }.
 */
export default function PlaceSearch({
  placeholder = 'Search an area or address',
  onPick,
  hint,
  autoFocus = false,
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)

  /** Search as they type — but wait for a pause, so we don't hammer the API. */
  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) {
      setResults([])
      setSearching(false)
      setError('')
      return
    }

    const controller = new AbortController()
    setSearching(true)
    setOpen(true)

    const timer = setTimeout(async () => {
      try {
        setResults(await searchPlaces(q, { signal: controller.signal }))
        setError('')
      } catch (err) {
        if (err.name !== 'AbortError') setError(err.message)
      } finally {
        setSearching(false)
      }
    }, 450)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  function choose(place) {
    onPick(place)
    setQuery('')
    setResults([])
    setOpen(false)
  }

  const showPanel = open && query.trim().length >= 3

  return (
    <div className="relative z-30">
      <div className="relative">
        <input
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          placeholder={placeholder}
          className="w-full rounded-2xl border border-ink/12 bg-white py-3.5 pr-12 pl-4 text-[15px] placeholder:text-ink-soft/60 focus:border-brand focus:outline-none"
        />
        <span className="absolute top-1/2 right-4 -translate-y-1/2 text-ink-soft">
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setOpen(false)
              }}
              aria-label="Clear search"
              className="tap text-lg"
            >
              ✕
            </button>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-5 w-5"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4.5 4.5" strokeLinecap="round" />
            </svg>
          )}
        </span>
      </div>

      {hint && !showPanel && <p className="mt-2 text-xs text-ink-soft">{hint}</p>}

      {showPanel && (
        <>
          {/* Tap anywhere else to dismiss the suggestions */}
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-0 cursor-default"
          />

          <div className="absolute inset-x-0 top-full z-10 mt-2 max-h-[55vh] overflow-y-auto rounded-[20px] bg-white shadow-[var(--shadow-lift)]">
            <p className="px-4 pt-3 pb-1 text-[10px] font-semibold tracking-wide text-ink-soft uppercase">
              Search results
            </p>

            {searching ? (
              <p className="px-4 py-5 text-center text-sm text-ink-soft">Dhoondh rahe hain…</p>
            ) : error ? (
              <p className="px-4 py-5 text-center text-sm text-danger">{error}</p>
            ) : results.length === 0 ? (
              <p className="px-4 py-5 text-center text-sm text-ink-soft">
                Kuch nahi mila. Try the area name, or a nearby landmark.
              </p>
            ) : (
              results.map((r, i) => (
                <button
                  type="button"
                  key={r.id}
                  onClick={() => choose(r)}
                  className={`tap flex w-full items-start gap-3 px-4 py-3.5 text-left ${
                    i > 0 ? 'border-t border-ink/8' : ''
                  }`}
                >
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cream-deep text-sm">
                    📍
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{r.title}</span>
                    <span className="line-clamp-2 block text-sm text-ink-soft">{r.subtitle}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}
