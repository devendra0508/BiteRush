import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/validate'
import { takeDraft } from '../../lib/importers'
import { useAuth } from '../../context/AuthContext'
import { useOwner } from '../../context/OwnerContext'
import OwnerShell from '../../components/layout/OwnerShell'
import MapPicker from '../../components/map/MapPicker'
import ImageUpload from '../../components/ui/ImageUpload'
import Input from '../../components/ui/Input'
import Textarea from '../../components/ui/Textarea'
import Toggle from '../../components/ui/Toggle'
import Button from '../../components/ui/Button'

/** An empty form, used when adding a restaurant. */
const BLANK = {
  name: '',
  description: '',
  cuisine: '',
  address: '',
  city: '',
  image_url: null,
  lat: null,
  lng: null,
  is_open: true,
}

/**
 * Create or edit a restaurant.
 *
 * The map pin is what the customer's delivery screen measures distance from,
 * so it is worth getting right — hence the big map rather than a lat/lng box.
 */
export default function RestaurantSetup() {
  const { user } = useAuth()
  const { restaurant, hasRestaurant, adopt, patchRestaurant } = useOwner()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // Quick Import sends the name in the URL, and any auto-filled details
  // (city, cuisine, description, map pin) parked for this screen to collect.
  const importedName = params.get('name')?.slice(0, 120) ?? ''
  const [draft] = useState(takeDraft)

  // "new" while adding a second restaurant, otherwise we edit the active one.
  const [adding, setAdding] = useState(false)
  const editing = hasRestaurant && !adding

  const [form, setForm] = useState(BLANK)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  // Load the active restaurant into the form (and reload if it is switched).
  useEffect(() => {
    if (editing && restaurant) {
      setForm({
        name: restaurant.name ?? '',
        description: restaurant.description ?? '',
        cuisine: restaurant.cuisine ?? '',
        address: restaurant.address ?? '',
        city: restaurant.city ?? '',
        image_url: restaurant.image_url ?? null,
        lat: restaurant.lat,
        lng: restaurant.lng,
        is_open: restaurant.is_open,
      })
    } else {
      setForm({
        ...BLANK,
        name: draft?.name || importedName,
        cuisine: draft?.cuisine ?? '',
        description: draft?.description ?? '',
        address: draft?.address ?? '',
        city: draft?.city ?? '',
        lat: draft?.lat ?? null,
        lng: draft?.lng ?? null,
      })
    }
    setSaved(false)
    setError('')
    // Only re-fill when a different restaurant is picked — not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant?.id, editing, importedName, draft])

  const set = (key) => (value) => {
    setForm((f) => ({ ...f, [key]: value }))
    setSaved(false)
  }

  const point = form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null

  async function handleSubmit(e) {
    e.preventDefault()

    if (!form.name.trim()) {
      setError('Your restaurant needs a name.')
      return
    }
    // The customer feed only shows restaurants in the customer's own city,
    // so without this nobody would ever see this place.
    if (!form.city.trim()) {
      setError('Which city are you in? Customers only see restaurants in their own city.')
      return
    }

    setSaving(true)
    setError('')

    const row = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      cuisine: form.cuisine.trim() || null,
      address: form.address.trim() || null,
      city: form.city.trim(),
      image_url: form.image_url,
      lat: form.lat,
      lng: form.lng,
      is_open: form.is_open,
    }

    try {
      if (editing) {
        await patchRestaurant(row)
      } else {
        const { data, error: e1 } = await supabase
          .from('restaurants')
          .insert({ ...row, owner_id: user.id })
          .select()
          .single()
        if (e1) throw new Error(e1.message)
        adopt(data)
        setAdding(false)
        navigate('/owner/menu')
        return
      }
      setSaved(true)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <OwnerShell>
      <header className="pt-10 pb-6">
        <h1 className="text-3xl leading-tight text-ink">
          {editing ? 'Restaurant details' : 'New restaurant'}
        </h1>
        <p className="mt-2 text-[15px] text-ink-soft">
          {editing
            ? 'This is exactly what customers see when they open your page.'
            : 'Tell customers who you are and where to find you.'}
        </p>
      </header>

      {!editing && draft?.description && (
        <p className="mb-5 rounded-2xl bg-amber/12 px-4 py-3 text-sm text-ink">
          ✨ Cuisine aur description naam se guess ki hain — ek baar padh ke theek kar lo.
          City aur map pin OpenStreetMap se aaye hain.
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <ImageUpload
          label="Cover photo"
          value={form.image_url}
          onChange={set('image_url')}
          hint="A wide shot of your food or your shopfront works best."
        />

        <Input
          label="Restaurant name"
          value={form.name}
          onChange={(e) => set('name')(e.target.value)}
          placeholder="Anna's Dosa Corner"
          required
        />

        <Textarea
          label="Description"
          value={form.description}
          onChange={(e) => set('description')(e.target.value)}
          placeholder="Crispy dosas and filter coffee, made fresh since 1998."
          hint="One or two lines. It shows under your name."
        />

        <Input
          label="Cuisine"
          value={form.cuisine}
          onChange={(e) => set('cuisine')(e.target.value)}
          placeholder="South Indian"
          hint="Shown under your name on the customer's home feed."
        />

        <Input
          label="Address"
          value={form.address}
          onChange={(e) => set('address')(e.target.value)}
          placeholder="12 Church Street"
        />

        <Input
          label="City"
          value={form.city}
          onChange={(e) => set('city')(e.target.value)}
          placeholder="Bengaluru"
          required
          hint="Important: customers only see restaurants in the city they are in."
        />

        <div>
          <span className="mb-1.5 block text-sm font-semibold text-ink">Where you are</span>
          <MapPicker
            value={point}
            onChange={({ lat, lng }) => setForm((f) => ({ ...f, lat, lng }))}
            hint="Tap the map to drop your pin, or use your current location."
          />
        </div>

        <div className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
          <Toggle
            checked={form.is_open}
            onChange={set('is_open')}
            label="Open for orders"
            hint="Turn this off when the kitchen shuts."
          />
        </div>

        {error && (
          <p className="rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
        )}
        {saved && !error && (
          <p className="rounded-2xl bg-brand-wash px-4 py-3 text-sm font-semibold text-brand">
            Saved ✅ Customers see the new details straight away.
          </p>
        )}

        <Button type="submit" variant="brand" size="lg" full loading={saving}>
          {editing ? 'Save changes' : 'Create restaurant'}
        </Button>

        {adding && (
          <Button type="button" variant="ghost" full onClick={() => setAdding(false)}>
            Cancel
          </Button>
        )}
      </form>

      {editing && (
        <div className="mt-8 border-t border-ink/8 pt-6">
          <button
            onClick={() => setAdding(true)}
            className="tap w-full rounded-[20px] border border-dashed border-ink/20 py-4 text-sm font-semibold text-ink-soft"
          >
            ＋ Add another restaurant
          </button>
        </div>
      )}
    </OwnerShell>
  )
}
