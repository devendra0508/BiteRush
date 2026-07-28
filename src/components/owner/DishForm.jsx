import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { CATEGORIES } from '../../lib/config'
import { round2, rupees } from '../../lib/money'
import { clean, isSaneAmount, isSaneDiscount, isSaneName, friendlyError } from '../../lib/validate'
import ImageUpload from '../ui/ImageUpload'
import Input from '../ui/Input'
import Textarea from '../ui/Textarea'
import Select from '../ui/Select'
import Toggle from '../ui/Toggle'
import Button from '../ui/Button'

/**
 * Add or edit one dish, in a sheet that slides up over the menu.
 *
 * `dish` is the row being edited, or null when adding a new one.
 * `onSaved(row)` hands the saved row back so the list can update without
 * refetching everything.
 */

/** A timestamp from the database -> the value a datetime-local input wants. */
function toInputValue(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** ...and back again. The input is in the owner's own timezone. */
function fromInputValue(value) {
  return value ? new Date(value).toISOString() : null
}

/** Today at 21:00 — the usual "start discounting the leftovers" moment. */
function tonightAt(hour = 21) {
  const d = new Date()
  d.setHours(hour, 0, 0, 0)
  return toInputValue(d.toISOString())
}

function blank() {
  return {
    name: '',
    description: '',
    price: '',
    category: 'main',
    image_url: null,
    is_available: true,
    is_rescue_deal: false,
    rescue_discount_pct: 30,
    rescue_active_from: tonightAt(),
  }
}

function fromDish(dish) {
  return {
    name: dish.name ?? '',
    description: dish.description ?? '',
    price: String(dish.price ?? ''),
    category: dish.category ?? 'main',
    image_url: dish.image_url ?? null,
    is_available: dish.is_available,
    is_rescue_deal: dish.is_rescue_deal,
    rescue_discount_pct: dish.rescue_discount_pct ?? 30,
    rescue_active_from: toInputValue(dish.rescue_active_from) || tonightAt(),
  }
}

export default function DishForm({ dish, restaurantId, onClose, onSaved }) {
  const [form, setForm] = useState(() => (dish ? fromDish(dish) : blank()))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  const price = Number(form.price)
  const pct = Number(form.rescue_discount_pct)
  const discounted =
    Number.isFinite(price) && form.is_rescue_deal ? round2(price * (1 - pct / 100)) : null

  async function handleSubmit(e) {
    e.preventDefault()

    if (!isSaneName(form.name, 120)) return setError('Give the dish a name (2–120 characters).')
    if (!isSaneAmount(price, { min: 0, max: 100000 })) {
      return setError('Enter a price between ₹0 and ₹1,00,000.')
    }
    if (form.is_rescue_deal) {
      if (!isSaneDiscount(pct)) {
        return setError('The rescue discount must be between 1% and 90%.')
      }
      if (!form.rescue_active_from) {
        return setError('Choose when the rescue discount starts.')
      }
    }

    setSaving(true)
    setError('')

    const row = {
      restaurant_id: restaurantId,
      name: clean(form.name, 120),
      description: clean(form.description, 300) || null,
      price: round2(price),
      category: form.category,
      image_url: form.image_url,
      is_available: form.is_available,
      is_rescue_deal: form.is_rescue_deal,
      // Kept null when the deal is off, so old settings never linger.
      rescue_discount_pct: form.is_rescue_deal ? Math.round(pct) : null,
      rescue_active_from: form.is_rescue_deal ? fromInputValue(form.rescue_active_from) : null,
    }

    const query = dish
      ? supabase.from('menu_items').update(row).eq('id', dish.id)
      : supabase.from('menu_items').insert(row)

    const { data, error: e1 } = await query.select().single()

    setSaving(false)
    if (e1) {
      setError(friendlyError(e1))
      return
    }
    onSaved(data)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center">
      <form
        onSubmit={handleSubmit}
        className="animate-rise max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-cream p-6 pb-10 shadow-[var(--shadow-lift)] sm:rounded-[28px]"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-2xl text-ink">{dish ? 'Edit dish' : 'Add a dish'}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="tap -mt-1 flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg text-ink-soft shadow-[var(--shadow-soft)]"
          >
            ✕
          </button>
        </div>

        <div className="space-y-5">
          <ImageUpload
            label="Photo"
            value={form.image_url}
            onChange={set('image_url')}
            aspect="aspect-square"
            fallback="🍛"
            hint="Square photos look best on the menu."
          />

          <Input
            label="Dish name"
            value={form.name}
            onChange={(e) => set('name')(e.target.value)}
            placeholder="Masala dosa"
            required
          />

          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => set('description')(e.target.value)}
            placeholder="Crispy rice crepe with spiced potato, chutney and sambar."
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Price (₹)"
              type="number"
              min="0"
              step="1"
              inputMode="decimal"
              value={form.price}
              onChange={(e) => set('price')(e.target.value)}
              placeholder="120"
              required
            />
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => set('category')(e.target.value)}
              hint="Mains and sides feed the budget combo finder."
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
            <Toggle
              checked={form.is_available}
              onChange={set('is_available')}
              label="Available today"
              hint="Turn off when you run out — it shows as sold out."
            />
          </div>

          {/* ---- Leftover Rescue ---- */}
          <div className="rounded-[20px] bg-night p-5 text-white shadow-[var(--shadow-soft)]">
            <Toggle
              dark
              checked={form.is_rescue_deal}
              onChange={set('is_rescue_deal')}
              label="🌙 Rescue deal"
              hint="Discount this dish late at night instead of throwing it away."
            />

            {form.is_rescue_deal && (
              <div className="mt-5 space-y-4 border-t border-night-line pt-5">
                <label className="block">
                  <span className="mb-2 flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-white">Discount</span>
                    <span className="text-sm font-bold text-amber">{pct || 0}% off</span>
                  </span>
                  <input
                    type="range"
                    min="10"
                    max="90"
                    step="5"
                    value={form.rescue_discount_pct}
                    onChange={(e) => set('rescue_discount_pct')(Number(e.target.value))}
                    className="w-full accent-amber"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-white">
                    Discount starts at
                  </span>
                  <input
                    type="datetime-local"
                    value={form.rescue_active_from}
                    onChange={(e) => set('rescue_active_from')(e.target.value)}
                    className="w-full rounded-2xl border border-night-line bg-night-soft px-4 py-3 text-[15px] text-white focus:border-amber focus:outline-none"
                  />
                  <span className="mt-1.5 block text-xs text-white/60">
                    Before this time the dish sells at full price.
                  </span>
                </label>

                <div className="flex flex-wrap gap-2">
                  {[
                    ['Tonight 8 PM', 20],
                    ['Tonight 9 PM', 21],
                    ['Tonight 10 PM', 22],
                  ].map(([label, hour]) => (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => set('rescue_active_from')(tonightAt(hour))}
                      className="tap rounded-full border border-night-line px-3 py-1.5 text-xs font-semibold text-white/80"
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {discounted != null && Number.isFinite(price) && price > 0 && (
                  <p className="rounded-2xl bg-night-soft px-4 py-3 text-sm text-white/80">
                    Customers pay{' '}
                    <strong className="text-amber">{rupees(discounted)}</strong> instead of{' '}
                    <span className="line-through">{rupees(price)}</span> after that time.
                  </p>
                )}
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
          )}

          <div className="flex gap-3">
            <Button type="button" variant="ghost" full onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" full loading={saving}>
              {dish ? 'Save dish' : 'Add dish'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}
