import { round2 } from './money'

/**
 * Leftover Rescue helpers.
 *
 * A dish is a "rescue deal" when the owner has flagged it AND the discount
 * start time has passed (for example, 20% off after 9pm). Before that time it
 * behaves like any normal dish at full price.
 */

/** Is this dish currently discounted? */
export function isRescueActive(item, now = new Date()) {
  if (!item?.is_rescue_deal) return false
  if (!item.rescue_active_from) return false
  return new Date(item.rescue_active_from) <= now
}

/** The price the customer actually pays right now. */
export function effectivePrice(item, now = new Date()) {
  const base = Number(item?.price ?? 0)
  if (!isRescueActive(item, now)) return round2(base)
  return round2(base * (1 - Number(item.rescue_discount_pct) / 100))
}

/** How much they save on this dish right now (0 if not on offer). */
export function savings(item, now = new Date()) {
  return round2(Number(item?.price ?? 0) - effectivePrice(item, now))
}
