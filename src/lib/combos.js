import { round2 } from './money'
import { effectivePrice, savings } from './rescue'

/**
 * Reverse Order — the budget combo finder.
 *
 * Normal apps: pick food, find out the price. Here you say "I have ₹200" and
 * it works backwards to the best meals you can actually afford.
 *
 * "Best" means: uses most of the budget (a ₹195 meal beats a ₹90 one),
 * includes a proper main dish, and mixes categories rather than handing you
 * three identical drinks.
 */

/** Never build combos from more than this many dishes — keeps it instant. */
const MAX_CANDIDATES = 30

/** How many dishes can go in one combo. */
const MAX_ITEMS = 3

/**
 * @param items   menu rows from one restaurant
 * @param budget  rupees the customer has
 * @returns       up to `limit` combos, best first
 */
export function findCombos(items, budget, { limit = 5, now = new Date() } = {}) {
  const money = Number(budget)
  if (!Number.isFinite(money) || money <= 0) return []

  // Only dishes that are actually orderable and on their own affordable.
  const candidates = items
    .filter((i) => i.is_available)
    .map((i) => ({ item: i, price: effectivePrice(i, now) }))
    .filter((c) => c.price > 0 && c.price <= money)
    .sort((a, b) => b.price - a.price)
    .slice(0, MAX_CANDIDATES)

  if (!candidates.length) return []

  const found = []

  /** Walk the candidate list, building every combo up to MAX_ITEMS dishes. */
  function build(startAt, picked, total) {
    if (picked.length) found.push({ picked: [...picked], total: round2(total) })
    if (picked.length === MAX_ITEMS) return

    for (let i = startAt; i < candidates.length; i++) {
      const next = candidates[i]
      if (total + next.price > money) continue // too expensive, skip it
      picked.push(next)
      build(i + 1, picked, total + next.price)
      picked.pop()
    }
  }

  build(0, [], 0)

  return found
    .map((combo) => {
      const categories = new Set(combo.picked.map((c) => c.item.category))
      return {
        items: combo.picked.map((c) => c.item),
        prices: combo.picked.map((c) => c.price),
        total: combo.total,
        left: round2(money - combo.total),
        saved: round2(
          combo.picked.reduce((sum, c) => sum + savings(c.item, now), 0),
        ),
        hasMain: categories.has('main'),
        variety: categories.size,
      }
    })
    .sort((a, b) => score(b, money) - score(a, money))
    .slice(0, limit)
}

/**
 * Higher is better. Filling the budget matters most; a main dish and some
 * variety are worth a nudge each.
 */
function score(combo, budget) {
  const used = combo.total / budget // 0…1, how much of the budget is spent
  return used * 100 + (combo.hasMain ? 12 : 0) + combo.variety * 4
}

/** A short label like "Main + drink" for the combo card. */
export function comboShape(combo) {
  const names = { main: 'Main', side: 'Side', drink: 'Drink', dessert: 'Dessert' }
  return combo.items.map((i) => names[i.category] ?? 'Dish').join(' + ')
}
