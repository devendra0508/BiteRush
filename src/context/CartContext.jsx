import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { DELIVERY_FEE, TAX_PCT } from '../lib/config'
import { effectivePrice } from '../lib/rescue'
import { round2 } from '../lib/money'

/**
 * The shopping cart.
 *
 * Deliberately works for logged-OUT visitors too — just like Swiggy, you can
 * fill a cart as a guest and only sign in when you check out. It is saved in
 * the browser's localStorage so it survives a refresh or a trip to the login
 * screen.
 *
 * An order can only be from one restaurant at a time, so adding a dish from a
 * different restaurant asks first before clearing the cart.
 */
const CartContext = createContext(null)

const STORAGE_KEY = 'reverse.cart.v1'

function readStoredCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { restaurant: null, lines: [], people: [] }
    const parsed = JSON.parse(raw)
    return {
      restaurant: parsed.restaurant ?? null,
      lines: Array.isArray(parsed.lines) ? parsed.lines : [],
      people: Array.isArray(parsed.people) ? parsed.people : [],
    }
  } catch {
    return { restaurant: null, lines: [], people: [] }
  }
}

export function CartProvider({ children }) {
  const [cart, setCart] = useState(readStoredCart)

  // Save to the browser whenever the cart changes.
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart))
  }, [cart])

  /** Turn a menu row into a cart line. */
  function toLine(item) {
    return {
      id: item.id,
      name: item.name,
      price: Number(item.price),
      image_url: item.image_url,
      category: item.category,
      // Rescue info is kept so the discount stays visible in the cart
      is_rescue_deal: item.is_rescue_deal,
      rescue_discount_pct: item.rescue_discount_pct,
      rescue_active_from: item.rescue_active_from,
      qty: 1,
      assignedTo: null, // Split Cart fills this in later
    }
  }

  /**
   * Add one or more dishes. `restaurant` is where they come from.
   * Returns 'ok' | 'other-restaurant' so the screen can show a confirm box.
   *
   * Several dishes go in one go rather than in a loop of addItem calls —
   * the Reverse Order combo finder adds three at once, and a loop would be
   * working from a stale copy of the cart.
   */
  function addItems(items, restaurant, { force = false } = {}) {
    const differentRestaurant =
      cart.restaurant && cart.restaurant.id !== restaurant.id && cart.lines.length > 0

    if (differentRestaurant && !force) return 'other-restaurant'

    setCart((prev) => {
      const startFresh = differentRestaurant
      let lines = startFresh ? [] : prev.lines

      for (const item of items) {
        lines = lines.some((l) => l.id === item.id)
          ? lines.map((l) => (l.id === item.id ? { ...l, qty: l.qty + 1 } : l))
          : [...lines, toLine(item)]
      }

      return {
        restaurant: { id: restaurant.id, name: restaurant.name },
        lines,
        people: startFresh ? [] : prev.people,
      }
    })

    return 'ok'
  }

  /** Add a single dish. */
  function addItem(item, restaurant, options) {
    return addItems([item], restaurant, options)
  }

  /** Change how many of a dish are in the cart. Zero removes it. */
  function setQty(itemId, qty) {
    setCart((prev) => {
      const lines =
        qty <= 0
          ? prev.lines.filter((l) => l.id !== itemId)
          : prev.lines.map((l) => (l.id === itemId ? { ...l, qty } : l))
      return {
        ...prev,
        lines,
        restaurant: lines.length ? prev.restaurant : null,
      }
    })
  }

  function removeItem(itemId) {
    setQty(itemId, 0)
  }

  function clearCart() {
    setCart({ restaurant: null, lines: [], people: [] })
  }

  /** How many of this dish are in the cart right now. */
  function qtyOf(itemId) {
    return cart.lines.find((l) => l.id === itemId)?.qty ?? 0
  }

  // ---- Split Cart (Feature A) — the people sharing this order ----
  function addPerson(name) {
    const clean = name.trim()
    if (!clean) return
    setCart((prev) =>
      prev.people.some((p) => p.toLowerCase() === clean.toLowerCase())
        ? prev
        : { ...prev, people: [...prev.people, clean] },
    )
  }

  function removePerson(name) {
    setCart((prev) => ({
      ...prev,
      people: prev.people.filter((p) => p !== name),
      // Unassign anything that belonged to them
      lines: prev.lines.map((l) => (l.assignedTo === name ? { ...l, assignedTo: null } : l)),
    }))
  }

  function assignLine(itemId, personName) {
    setCart((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.id === itemId ? { ...l, assignedTo: personName } : l)),
    }))
  }

  /** Running totals, recalculated whenever the cart changes. */
  const totals = useMemo(() => {
    const subtotal = round2(
      cart.lines.reduce((sum, l) => sum + effectivePrice(l) * l.qty, 0),
    )
    const saved = round2(
      cart.lines.reduce((sum, l) => sum + (Number(l.price) - effectivePrice(l)) * l.qty, 0),
    )
    const deliveryFee = cart.lines.length ? DELIVERY_FEE : 0
    const tax = round2((subtotal * TAX_PCT) / 100)
    const total = round2(subtotal + deliveryFee + tax)
    const count = cart.lines.reduce((n, l) => n + l.qty, 0)
    return { subtotal, saved, deliveryFee, tax, total, count }
  }, [cart.lines])

  const value = {
    restaurant: cart.restaurant,
    lines: cart.lines,
    people: cart.people,
    totals,
    isEmpty: cart.lines.length === 0,
    addItem,
    addItems,
    setQty,
    removeItem,
    clearCart,
    qtyOf,
    addPerson,
    removePerson,
    assignLine,
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
