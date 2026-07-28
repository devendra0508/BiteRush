/**
 * Location helpers.
 *
 * Turning coordinates into a city name is called "reverse geocoding". We use
 * OpenStreetMap's free Nominatim service for it — no key, no signup. It asks
 * that we keep requests occasional, which we do: only when someone actually
 * taps the location bar.
 */

const NOMINATIM = 'https://nominatim.openstreetmap.org'

/**
 * Nominatim names the same thing differently depending on the place,
 * so try the likely fields in order of how specific they are.
 */
function pickCity(a = {}) {
  return a.city ?? a.town ?? a.village ?? a.municipality ?? a.state_district ?? a.county ?? null
}

/**
 * Coordinates -> { city, area, label }.
 * `city` is what the restaurant feed matches on; `area` is the smaller
 * neighbourhood name shown underneath it.
 */
export async function reverseGeocode(lat, lng) {
  const url = `${NOMINATIM}/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`

  const res = await fetch(url, { headers: { 'Accept-Language': 'en' } })
  if (!res.ok) throw new Error('Could not look up that location. Try again in a moment.')

  const data = await res.json()
  const a = data.address ?? {}

  return {
    city: pickCity(a),
    area: a.suburb ?? a.neighbourhood ?? a.city_district ?? a.road ?? null,
    label: data.display_name ?? null,
  }
}

/**
 * Type-ahead search: "saket" -> a list of real places to choose from.
 *
 * Results come back as { id, title, subtitle, city, lat, lng } — the title is
 * the place name, the subtitle is the rest of the address underneath it.
 * Limited to India, which is where this app delivers.
 *
 * Pass an AbortSignal so a slow reply for an old keystroke can be dropped.
 */
export async function searchPlaces(query, { signal } = {}) {
  const q = query.trim()
  if (q.length < 3) return []

  const url =
    `${NOMINATIM}/search?format=jsonv2&q=${encodeURIComponent(q)}` +
    '&countrycodes=in&addressdetails=1&limit=8'

  const res = await fetch(url, { headers: { 'Accept-Language': 'en' }, signal })
  if (!res.ok) throw new Error('Search is busy right now. Try again in a moment.')

  const data = await res.json()

  return data.map((r) => {
    const parts = (r.display_name ?? '').split(',').map((s) => s.trim())
    return {
      id: String(r.place_id),
      title: r.name || parts[0] || 'Unknown place',
      subtitle: parts.slice(1).join(', '),
      full: r.display_name ?? '',
      city: pickCity(r.address),
      lat: Number(r.lat),
      lng: Number(r.lon),
    }
  })
}

/** Ask the browser where the user is. Resolves to { lat, lng }. */
export function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('This browser cannot share a location.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () =>
        reject(
          new Error(
            'Location permission was blocked. Pick your spot on the map instead.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  })
}

/**
 * Straight-line distance between two points, in kilometres.
 * (The "haversine" formula — it accounts for the curve of the earth.)
 */
export function distanceKm(from, to) {
  if (!from || !to || from.lat == null || to.lat == null) return null

  const R = 6371 // earth's radius in km
  const toRad = (deg) => (deg * Math.PI) / 180

  const dLat = toRad(to.lat - from.lat)
  const dLng = toRad(to.lng - from.lng)

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2

  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10
}

/** "851 m" when it is close, "8.1 km" when it is not. */
export function formatDistance(km) {
  if (km == null) return null
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km} km`
}

/** "Bengaluru" and "bengaluru " are the same city. */
export function sameCity(a, b) {
  if (!a || !b) return false
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}
