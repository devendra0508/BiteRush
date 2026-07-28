import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { getCurrentPosition, reverseGeocode } from '../lib/geo'
import { friendlyError } from '../lib/validate'

/**
 * Where the customer is right now, plus the addresses they have saved.
 *
 * The city is the important bit: the home feed only shows restaurants in the
 * same city. It lives on the user's profile row, so it survives a refresh and
 * follows them to another device. The friendly line underneath ("Aamra Estate
 * Colony…") is only for showing, so that one lives in the browser.
 *
 * On the very first login we ask the browser for the location automatically.
 * If they say no, nothing breaks — they can search, pick on a map, or save
 * an address by hand.
 */
const LocationContext = createContext(null)

const LINE_KEY = 'reverse.location.line'
const SELECTED_KEY = 'reverse.location.addressId'

/** Layout route: makes the location available to every customer screen. */
export function LocationProvider() {
  const { user, profile, refreshProfile } = useAuth()

  const [city, setCity] = useState(profile?.city ?? null)
  const [line, setLine] = useState(() => localStorage.getItem(LINE_KEY) || null)
  const [coords, setCoords] = useState(
    profile?.location_lat != null
      ? { lat: profile.location_lat, lng: profile.location_lng }
      : null,
  )

  const [addresses, setAddresses] = useState([])
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(SELECTED_KEY))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Only ever auto-ask for GPS once per visit, however many screens mount.
  const askedOnce = useRef(false)

  // ---------------------------------------------------------------
  // Saving where we are
  // ---------------------------------------------------------------

  /** Write the current city and pin onto the profile row. */
  const saveToProfile = useCallback(
    async (nextCity, point) => {
      const { error: e } = await supabase
        .from('profiles')
        .update({
          city: nextCity,
          location_lat: point?.lat ?? null,
          location_lng: point?.lng ?? null,
        })
        .eq('id', user.id)

      if (e) throw new Error(e.message)
      await refreshProfile()
    },
    [user.id, refreshProfile],
  )

  /** Use a place we already know the details of — a search hit or a saved address. */
  const setPlace = useCallback(
    async ({ city: nextCity, lat, lng, line: nextLine }) => {
      if (!nextCity) {
        setError("That place has no city attached. Try a more specific search.")
        return
      }
      setBusy(true)
      setError('')
      try {
        setCity(nextCity)
        setCoords(lat != null ? { lat, lng } : null)
        setLine(nextLine ?? null)
        if (nextLine) localStorage.setItem(LINE_KEY, nextLine)
        else localStorage.removeItem(LINE_KEY)

        await saveToProfile(nextCity, lat != null ? { lat, lng } : null)
      } catch (err) {
        setError(friendlyError(err))
        throw err
      } finally {
        setBusy(false)
      }
    },
    [saveToProfile],
  )

  /** Coordinates -> look up the city -> use it. Shared by GPS and the map. */
  const applyPoint = useCallback(
    async (point) => {
      setBusy(true)
      setError('')
      try {
        const found = await reverseGeocode(point.lat, point.lng)
        if (!found.city) {
          throw new Error("Couldn't work out the city from that spot. Try searching instead.")
        }
        await setPlace({
          city: found.city,
          lat: point.lat,
          lng: point.lng,
          line: found.label ?? found.area,
        })
        return found
      } catch (err) {
        setError(friendlyError(err))
        throw err
      } finally {
        setBusy(false)
      }
    },
    [setPlace],
  )

  /** Ask the browser where we are, then look up the city. */
  const detect = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const point = await getCurrentPosition()
      return await applyPoint(point)
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
      throw err
    }
  }, [applyPoint])

  // ---------------------------------------------------------------
  // Saved addresses
  // ---------------------------------------------------------------

  const loadAddresses = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (e) {
      setError(friendlyError(e))
      return []
    }
    setAddresses(data ?? [])
    return data ?? []
  }, [user.id])

  /** Save a new address, select it, and start delivering there. */
  const addAddress = useCallback(
    async ({ label, building, street, area, instructions, city: addrCity, lat, lng }) => {
      setBusy(true)
      setError('')
      try {
        // `line` is the whole thing as one piece of text, for showing quickly.
        const composed = [building, street, area].filter((p) => p && p.trim()).join(', ')

        const { data, error: e } = await supabase
          .from('addresses')
          .insert({
            user_id: user.id,
            label: label?.trim() || 'Other',
            line: composed,
            building: building?.trim() || null,
            street: street?.trim() || null,
            area: area || null,
            instructions: instructions?.trim() || null,
            city: addrCity,
            lat,
            lng,
          })
          .select()
          .single()

        if (e) throw new Error(e.message)

        setAddresses((prev) => [data, ...prev])
        setSelectedId(data.id)
        await setPlace({ city: addrCity, lat, lng, line: composed })
        return data
      } catch (err) {
        setError(friendlyError(err))
        throw err
      } finally {
        setBusy(false)
      }
    },
    [user.id, setPlace],
  )

  /** Choose which saved address the next order goes to. */
  const selectAddress = useCallback(
    async (address) => {
      setSelectedId(address.id)
      await setPlace({
        city: address.city,
        lat: address.lat,
        lng: address.lng,
        line: address.line,
      })
    },
    [setPlace],
  )

  const removeAddress = useCallback(
    async (id) => {
      const { error: e } = await supabase.from('addresses').delete().eq('id', id)
      if (e) {
        setError(friendlyError(e))
        return
      }
      setAddresses((prev) => prev.filter((a) => a.id !== id))
      if (selectedId === id) setSelectedId(null)
    },
    [selectedId],
  )

  // Remember the chosen address between visits.
  useEffect(() => {
    if (selectedId) localStorage.setItem(SELECTED_KEY, selectedId)
    else localStorage.removeItem(SELECTED_KEY)
  }, [selectedId])

  // ---------------------------------------------------------------
  // Startup
  // ---------------------------------------------------------------

  useEffect(() => {
    loadAddresses()
  }, [loadAddresses])

  // Keep in step if the profile is reloaded elsewhere.
  useEffect(() => {
    if (profile?.city && !city) setCity(profile.city)
    if (profile?.location_lat != null && !coords) {
      setCoords({ lat: profile.location_lat, lng: profile.location_lng })
    }
  }, [profile?.city, profile?.location_lat]) // eslint-disable-line react-hooks/exhaustive-deps

  // First visit with no saved city: ask the browser once, quietly.
  useEffect(() => {
    if (askedOnce.current) return
    if (profile?.city) return
    askedOnce.current = true
    detect().catch(() => {
      // "No" is a perfectly normal answer — the location screen offers
      // search, a map, and saved addresses instead.
    })
  }, [profile?.city, detect])

  // The address the next order goes to: whichever they picked, or their
  // most recent one if they have not picked yet.
  const selectedAddress = addresses.find((a) => a.id === selectedId) ?? addresses[0] ?? null

  const value = {
    city,
    line,
    coords,
    addresses,
    selectedAddress,
    busy,
    error,
    hasLocation: Boolean(city),
    detect,
    applyPoint,
    setPlace,
    loadAddresses,
    addAddress,
    selectAddress,
    removeAddress,
    clearError: () => setError(''),
  }

  return (
    <LocationContext.Provider value={value}>
      <Outlet />
    </LocationContext.Provider>
  )
}

export function useLocationCity() {
  const ctx = useContext(LocationContext)
  if (!ctx) throw new Error('useLocationCity must be used inside <LocationProvider>')
  return ctx
}
