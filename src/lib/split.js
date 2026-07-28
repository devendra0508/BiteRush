import { round2 } from './money'
import { effectivePrice } from './rescue'

/**
 * Split Cart maths.
 *
 * Everyone pays for the dishes they were assigned. Anything nobody claimed —
 * plus the delivery fee and tax — is shared equally, which is how people
 * actually settle a shared meal.
 *
 * The last person absorbs any rounding leftovers so the shares always add up
 * to the exact order total. Nobody ends up 3 paise short.
 */
export function splitBill({ lines, people, deliveryFee = 0, tax = 0 }) {
  if (!people.length) return []

  const lineTotal = (l) => round2(effectivePrice(l) * l.qty)

  // What each person's own dishes come to.
  const mine = Object.fromEntries(people.map((p) => [p, 0]))
  let unclaimed = 0

  for (const line of lines) {
    const amount = lineTotal(line)
    if (line.assignedTo && line.assignedTo in mine) mine[line.assignedTo] += amount
    else unclaimed += amount
  }

  const shared = round2(unclaimed + deliveryFee + tax)
  const perHead = shared / people.length

  const grandTotal = round2(
    lines.reduce((sum, l) => sum + lineTotal(l), 0) + deliveryFee + tax,
  )

  const rows = people.map((name) => ({
    name,
    items: lines.filter((l) => l.assignedTo === name),
    itemsTotal: round2(mine[name]),
    share: round2(perHead),
    amount: round2(mine[name] + perHead),
  }))

  // Push any rounding drift onto the last person.
  const drift = round2(grandTotal - rows.reduce((sum, r) => sum + r.amount, 0))
  if (drift !== 0) {
    const last = rows[rows.length - 1]
    last.amount = round2(last.amount + drift)
  }

  return rows
}

/** Dishes nobody has claimed yet — the cart nags about these before checkout. */
export function unassignedLines(lines, people) {
  return lines.filter((l) => !l.assignedTo || !people.includes(l.assignedTo))
}
