import { useEffect, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { DEFAULT_MAP_CENTER } from '../../lib/config'

/**
 * Pick a point on a map.
 *
 * Tap anywhere, or drag the pin, and `onChange({ lat, lng })` fires.
 * Used by the owner to place their restaurant, and later by customers to
 * drop a delivery pin.
 *
 * The pin is drawn with HTML instead of Leaflet's default marker image —
 * that image does not survive bundling, and this way there is nothing to load.
 */
const pin = L.divIcon({
  className: '',
  html: `<div style="
    width:30px;height:30px;border-radius:50% 50% 50% 0;
    background:#1b4332;border:3px solid #faf6f0;
    transform:rotate(-45deg);
    box-shadow:0 6px 14px rgba(26,26,26,0.35);
  "></div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 30],
})

/** Listens for taps on the map. */
function ClickCatcher({ onPick }) {
  useMapEvents({
    click(e) {
      onPick({ lat: e.latlng.lat, lng: e.latlng.lng })
    },
  })
  return null
}

/** Slides the map over when the point changes from outside (e.g. "locate me"). */
function FollowPoint({ point }) {
  const map = useMap()
  useEffect(() => {
    if (point) map.flyTo([point.lat, point.lng], Math.max(map.getZoom(), 15), { duration: 0.6 })
  }, [point?.lat, point?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

export default function MapPicker({ value, onChange, height = 260, hint }) {
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')

  const center = value ?? DEFAULT_MAP_CENTER

  /** Ask the browser where we are. Needs https (or localhost) to work. */
  function locateMe() {
    if (!navigator.geolocation) {
      setError('This browser cannot share a location.')
      return
    }
    setLocating(true)
    setError('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLocating(false)
      },
      () => {
        setError('Could not get your location. Tap the map instead.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div>
      {/* `isolate` keeps Leaflet's own high z-indexes inside this box, so the
          map can never paint over the bottom navigation or a dialog. */}
      <div
        className="relative isolate overflow-hidden rounded-[20px] border border-ink/10"
        style={{ height }}
      >
        <MapContainer
          center={[center.lat, center.lng]}
          zoom={value ? 15 : 12}
          scrollWheelZoom={false}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickCatcher onPick={onChange} />
          <FollowPoint point={value} />

          {value && (
            <Marker
              position={[value.lat, value.lng]}
              icon={pin}
              draggable
              eventHandlers={{
                dragend(e) {
                  const { lat, lng } = e.target.getLatLng()
                  onChange({ lat, lng })
                },
              }}
            />
          )}
        </MapContainer>

        <button
          type="button"
          onClick={locateMe}
          className="tap absolute right-3 bottom-3 z-[1000] rounded-full bg-white px-4 py-2 text-xs font-bold text-brand shadow-[var(--shadow-soft)]"
        >
          {locating ? 'Dhoond rahe hain…' : '📍 Use my location'}
        </button>
      </div>

      {error ? (
        <p className="mt-2 text-xs text-danger">{error}</p>
      ) : (
        <p className="mt-2 text-xs text-ink-soft">
          {value
            ? `Pin dropped at ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}`
            : (hint ?? 'Tap the map to drop a pin.')}
        </p>
      )}
    </div>
  )
}
