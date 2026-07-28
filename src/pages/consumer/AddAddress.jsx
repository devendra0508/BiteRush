import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLocationCity } from '../../context/LocationContext'
import { reverseGeocode } from '../../lib/geo'
import { addressIcon } from '../../lib/address'
import { clean, isSaneName } from '../../lib/validate'
import MapPicker from '../../components/map/MapPicker'
import PlaceSearch from '../../components/map/PlaceSearch'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'

/** The three quick names, same as every delivery app. */
const KINDS = [
  { value: 'House', icon: '🏠' },
  { value: 'Office', icon: '💼' },
  { value: 'Other', icon: '📍' },
]

/**
 * Add a delivery address, in two steps.
 *
 *   1. Put the pin exactly where the food should arrive — search for the
 *      area, then nudge the pin to the right building.
 *   2. Fill in the parts a map can never know: which flat, which floor,
 *      and what to tell the delivery partner.
 *
 * `?next=` says where to go afterwards, so checkout can send you here and
 * get you straight back.
 */
export default function AddAddress() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next') || '/location'

  const { coords, addAddress, busy, error } = useLocationCity()

  const [step, setStep] = useState('map') // 'map' | 'details'
  const [pin, setPin] = useState(coords)

  // What the map says about the pin
  const [spot, setSpot] = useState({ title: null, area: null, city: null })
  const [looking, setLooking] = useState(false)

  // What only the customer knows
  const [kind, setKind] = useState('House')
  const [saveAs, setSaveAs] = useState('House')
  const [building, setBuilding] = useState('')
  const [street, setStreet] = useState('')
  const [instructions, setInstructions] = useState('')

  /** Whenever the pin moves, look up where it landed. */
  useEffect(() => {
    if (!pin) return
    let active = true
    setLooking(true)

    reverseGeocode(pin.lat, pin.lng)
      .then((found) => {
        if (!active) return
        setSpot({
          title: found.area ?? found.city ?? 'Dropped pin',
          area: found.label ?? found.area ?? '',
          city: found.city,
        })
      })
      .catch(() => {
        if (active) setSpot({ title: 'Dropped pin', area: '', city: null })
      })
      .finally(() => active && setLooking(false))

    return () => {
      active = false
    }
  }, [pin?.lat, pin?.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  function chooseKind(value) {
    setKind(value)
    // The name follows the button unless they have typed their own.
    if (KINDS.some((k) => k.value === saveAs) || !saveAs) setSaveAs(value)
  }

  async function save() {
    if (!pin || !building.trim() || !isSaneName(saveAs, 40)) return
    try {
      await addAddress({
        label: clean(saveAs, 40),
        building: clean(building, 120),
        street: clean(street, 120),
        area: spot.area,
        instructions: clean(instructions, 200),
        city: spot.city,
        lat: pin.lat,
        lng: pin.lng,
      })
      navigate(next, { replace: true })
    } catch {
      /* the message is shown on screen */
    }
  }

  const canSave = Boolean(pin && building.trim() && saveAs.trim() && !busy)

  // ---------------------------------------------------------------
  // Step 1 — the map
  // ---------------------------------------------------------------
  if (step === 'map') {
    return (
      <div className="min-h-dvh bg-cream">
        <div className="mx-auto max-w-lg px-5 pt-6 pb-40">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(next, { replace: true })}
              aria-label="Go back"
              className="tap flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-lg text-ink shadow-[var(--shadow-soft)]"
            >
              ←
            </button>
            <div className="min-w-0 flex-1">
              <PlaceSearch
                placeholder="Search an area or address"
                onPick={(place) => setPin({ lat: place.lat, lng: place.lng })}
              />
            </div>
          </div>

          <div className="mt-4">
            <MapPicker value={pin} onChange={setPin} height={380} />
          </div>
        </div>

        {/* The confirm card, pinned to the bottom like a delivery app */}
        <div className="fixed inset-x-0 bottom-0 z-40 bg-cream px-5 pt-4 pb-6 shadow-[0_-8px_24px_rgba(26,26,26,0.08)]">
          <div className="mx-auto max-w-lg">
            <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
              Place the pin at exact delivery location
            </p>

            <div className="mt-3 flex items-start gap-3">
              <span className="text-xl">📍</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold text-ink">
                  {looking ? 'Dhoondh rahe hain…' : (spot.title ?? 'Tap the map to drop a pin')}
                </p>
                <p className="line-clamp-2 text-sm text-ink-soft">{spot.area}</p>
              </div>
            </div>

            {error && <p className="mt-3 text-sm text-danger">{error}</p>}

            <div className="mt-4">
              <Button
                variant="brand"
                size="lg"
                full
                disabled={!pin || looking}
                onClick={() => setStep('details')}
              >
                Confirm &amp; proceed
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------
  // Step 2 — the details a map cannot know
  // ---------------------------------------------------------------
  return (
    <div className="min-h-dvh bg-cream-deep">
      <div className="sticky top-0 z-20 flex items-center gap-3 bg-cream px-5 py-4 shadow-[0_1px_0_rgba(26,26,26,0.06)]">
        <button
          onClick={() => setStep('map')}
          aria-label="Back to the map"
          className="tap shrink-0 text-2xl leading-none text-ink"
        >
          ←
        </button>
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{spot.title}</p>
          <p className="truncate text-xs text-ink-soft">{spot.area}</p>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-5 pt-5 pb-32">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
          Location details
        </h2>

        <div className="space-y-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
          {/* House / Office / Other */}
          <div className="flex gap-2 rounded-full bg-cream-deep p-1">
            {KINDS.map((k) => (
              <button
                key={k.value}
                onClick={() => chooseKind(k.value)}
                className={`tap flex-1 rounded-full px-3 py-2 text-sm font-semibold ${
                  kind === k.value ? 'bg-ink text-white' : 'text-ink-soft'
                }`}
              >
                {k.icon} {k.value}
              </button>
            ))}
          </div>

          <Input
            label="Building / Floor *"
            value={building}
            onChange={(e) => setBuilding(e.target.value)}
            placeholder="D39, 2nd floor"
            required
          />

          <Input
            label="Street (recommended)"
            value={street}
            onChange={(e) => setStreet(e.target.value)}
            placeholder="Aamra Estate Colony"
          />

          {/* Straight from the map — change it by moving the pin */}
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-ink">Area / Locality</span>
            <div className="flex items-stretch gap-3">
              <p className="min-w-0 flex-1 rounded-2xl border border-ink/12 bg-cream-deep px-4 py-3 text-sm text-ink-soft">
                {spot.area || 'Pick a spot on the map'}
              </p>
              <button
                onClick={() => setStep('map')}
                className="tap flex w-20 shrink-0 flex-col items-center justify-center rounded-2xl border border-ink/12 bg-white text-xs font-bold text-brand"
              >
                📍
                <span className="mt-1">Change</span>
              </button>
            </div>
          </div>

          <Input
            label="Save address as *"
            value={saveAs}
            onChange={(e) => setSaveAs(e.target.value)}
            placeholder="Home, Work, Mummy's place…"
            hint="This is the name you'll see at checkout."
            required
          />
        </div>

        <h2 className="mt-6 mb-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">
          Delivery instructions
        </h2>
        <div className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
          <Input
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Ring the top bell, gate closes at 11pm…"
            hint="Optional — anything that helps them find you."
          />
        </div>

        {error && (
          <p className="mt-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
        )}
      </div>

      {/* Save button, always within thumb reach */}
      <div className="fixed inset-x-0 bottom-0 z-40 bg-cream px-5 pt-4 pb-6 shadow-[0_-8px_24px_rgba(26,26,26,0.08)]">
        <div className="mx-auto max-w-lg">
          <Button variant="brand" size="lg" full loading={busy} disabled={!canSave} onClick={save}>
            {addressIcon(saveAs)} Save address
          </Button>
          {!building.trim() && (
            <p className="mt-2 text-center text-xs text-ink-soft">
              Building / floor is needed before you can save.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
