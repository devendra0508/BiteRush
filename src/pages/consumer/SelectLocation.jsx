import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLocationCity } from '../../context/LocationContext'
import { distanceKm, formatDistance, reverseGeocode } from '../../lib/geo'
import { addressIcon, formatAddress } from '../../lib/address'
import MapPicker from '../../components/map/MapPicker'
import PlaceSearch from '../../components/map/PlaceSearch'
import Button from '../../components/ui/Button'

/**
 * "Select Your Location" — the full screen behind the address bar.
 *
 * Four ways in: search for an area, use the phone's GPS, drop a pin on a map,
 * or reuse an address you saved earlier. The map can be searched too, so you
 * never have to drag it halfway across the country.
 */
export default function SelectLocation() {
  const navigate = useNavigate()
  const {
    city,
    coords,
    addresses,
    selectedAddress,
    busy,
    error,
    detect,
    applyPoint,
    setPlace,
    selectAddress,
    removeAddress,
    clearError,
  } = useLocationCity()

  // "Pick on map" — set where you are without saving it as an address.
  // Saving a proper address is a bigger job, and lives on its own screen.
  const [sheet, setSheet] = useState(false)
  const [pin, setPin] = useState(coords)
  const [pinCity, setPinCity] = useState(null)

  const [confirmDelete, setConfirmDelete] = useState(null)

  /** Anything that sets the location sends you back to where you came from. */
  function done() {
    navigate(-1)
  }

  async function pickSuggestion(place) {
    try {
      await setPlace({ city: place.city, lat: place.lat, lng: place.lng, line: place.full })
      done()
    } catch {
      /* the message is already on screen */
    }
  }

  async function useMyLocation() {
    try {
      await detect()
      done()
    } catch {
      /* same */
    }
  }

  /** Deliver to one of the saved addresses from now on. */
  async function pickSaved(a) {
    try {
      await selectAddress(a)
      done()
    } catch {
      /* same */
    }
  }

  function openSheet() {
    clearError()
    setPin(coords)
    setPinCity(null)
    setSheet(true)
  }

  /**
   * Whenever the pin moves — by tapping the map, dragging it, or picking a
   * search result — look up what is there so we can prefill the address.
   */
  useEffect(() => {
    if (!sheet || !pin) return
    let active = true

    reverseGeocode(pin.lat, pin.lng)
      .then((found) => {
        if (!active) return
        setPinCity(found.city)
        setAddrLine(found.label ?? '')
      })
      .catch(() => {
        /* leave it blank — they can type it themselves */
      })

    return () => {
      active = false
    }
  }, [sheet, pin?.lat, pin?.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  async function useThisSpot() {
    if (!pin) return
    try {
      await applyPoint(pin)
      setSheet(false)
      done()
    } catch {
      /* message shown in the sheet */
    }
  }

  return (
    <div className="min-h-dvh bg-cream-deep">
      {/* ---- Header ---- */}
      <div className="sticky top-0 z-40 bg-cream px-5 pt-6 pb-4 shadow-[0_1px_0_rgba(26,26,26,0.06)]">
        <div className="mx-auto flex max-w-lg items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="tap text-2xl leading-none text-ink"
          >
            ←
          </button>
          <h1 className="text-xl text-ink">Select Your Location</h1>
        </div>

        <div className="mx-auto mt-4 max-w-lg">
          <PlaceSearch onPick={pickSuggestion} />
        </div>
      </div>

      <div className="mx-auto max-w-lg px-5 pb-16">
        {error && (
          <p className="mt-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
        )}

        {/* ---- The three quick actions ---- */}
        <div className="mt-5 grid grid-cols-3 gap-3">
          <button
            onClick={useMyLocation}
            disabled={busy}
            className="tap flex flex-col items-start gap-2 rounded-[18px] bg-white p-4 text-left disabled:opacity-60"
          >
            <span className="text-xl text-brand">◎</span>
            <span className="text-[13px] leading-tight font-semibold text-ink">
              Use Current Location
            </span>
          </button>

          <button
            onClick={() => navigate('/address/new?next=/location')}
            className="tap flex flex-col items-start gap-2 rounded-[18px] bg-white p-4 text-left"
          >
            <span className="text-xl text-amber">＋</span>
            <span className="text-[13px] leading-tight font-semibold text-ink">
              Add New Address
            </span>
          </button>

          <button
            onClick={() => openSheet('once')}
            className="tap flex flex-col items-start gap-2 rounded-[18px] bg-white p-4 text-left"
          >
            <span className="text-xl">🗺️</span>
            <span className="text-[13px] leading-tight font-semibold text-ink">Pick On Map</span>
          </button>
        </div>

        {city && (
          <p className="mt-4 rounded-2xl bg-brand-wash px-4 py-3 text-sm text-brand">
            Currently delivering to <strong>{city}</strong>
          </p>
        )}

        {/* ---- Saved addresses ---- */}
        <h2 className="mt-7 mb-2 text-xs font-semibold tracking-wide text-ink-soft uppercase">
          Saved addresses
        </h2>

        {addresses.length === 0 ? (
          <div className="rounded-[20px] bg-white px-5 py-8 text-center">
            <span className="text-3xl">🏠</span>
            <p className="mt-3 text-sm text-ink-soft">
              Koi address save nahi hai. Tap{' '}
              <strong className="text-ink">Add New Address</strong> to keep your home or
              office here for next time.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[20px] bg-white">
            {addresses.map((a, i) => {
              const away =
                coords && a.lat != null
                  ? formatDistance(distanceKm(coords, { lat: a.lat, lng: a.lng }))
                  : null

              return (
                <div
                  key={a.id}
                  className={`flex items-start gap-3 px-4 py-4 ${
                    i > 0 ? 'border-t border-ink/8' : ''
                  }`}
                >
                  <button
                    onClick={() => pickSaved(a)}
                    disabled={busy}
                    className="tap flex min-w-0 flex-1 items-start gap-3 text-left"
                  >
                    <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-cream-deep">
                      <span className="text-sm leading-none">{addressIcon(a.label)}</span>
                      {away && (
                        <span className="mt-0.5 text-[9px] leading-none font-semibold text-ink-soft">
                          {away}
                        </span>
                      )}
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
                      <span className="line-clamp-2 block text-sm text-ink-soft">
                        {formatAddress(a) || a.line}
                      </span>
                    </span>
                  </button>

                  <button
                    onClick={() => setConfirmDelete(a)}
                    aria-label={`Delete ${a.label}`}
                    className="tap shrink-0 rounded-full px-2 py-1 text-ink-soft"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      className="h-5 w-5"
                    >
                      <path
                        d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ---- Map sheet: set where you are, without saving an address ---- */}
      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-6">
          <div className="animate-rise flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-cream sm:rounded-[28px]">
            <div className="shrink-0 border-b border-ink/8 px-6 pt-4 pb-4">
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/15 sm:hidden" />
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-xl text-ink">Pick a spot on the map</h2>
                <button
                  onClick={() => setSheet(false)}
                  aria-label="Close"
                  className="tap flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg text-ink-soft shadow-[var(--shadow-soft)]"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              {error && (
                <p className="mb-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">
                  {error}
                </p>
              )}

              {/* Search the map: picking a result flies the pin there */}
              <div className="mb-4">
                <PlaceSearch
                  placeholder="Search to move the pin…"
                  hint="Search an area, then fine-tune by dragging the pin."
                  onPick={(place) => setPin({ lat: place.lat, lng: place.lng })}
                />
              </div>

              <MapPicker value={pin} onChange={setPin} height={220} />

              {pinCity && (
                <p className="mt-3 text-sm text-ink-soft">
                  City detected: <strong className="text-ink">{pinCity}</strong>
                </p>
              )}

              <div className="mt-6">
                <Button
                  variant="brand"
                  size="lg"
                  full
                  loading={busy}
                  disabled={!pin}
                  onClick={useThisSpot}
                >
                  Use this spot
                </Button>
                <p className="mt-2 text-center text-xs text-ink-soft">
                  Want to keep it for next time? Use{' '}
                  <strong className="text-ink">Add New Address</strong> instead.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---- Delete confirm ---- */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 px-5 pb-8 sm:items-center sm:pb-0">
          <div className="w-full max-w-lg rounded-[24px] bg-white p-6 shadow-[var(--shadow-lift)]">
            <h3 className="text-xl text-ink">Delete “{confirmDelete.label}”?</h3>
            <p className="mt-2 text-sm text-ink-soft">{confirmDelete.line}</p>
            <div className="mt-6 flex gap-3">
              <Button variant="ghost" full onClick={() => setConfirmDelete(null)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                full
                onClick={() => {
                  removeAddress(confirmDelete.id)
                  setConfirmDelete(null)
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
