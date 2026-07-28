/** Money helpers. Everything is in rupees. */

/** Round to 2 decimal places, avoiding floating point noise like 12.300000000001 */
export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100
}

/**
 * Format a number as rupees for display.
 * Whole numbers show as "₹250", amounts with paise as "₹249.50".
 */
export function rupees(n) {
  const v = round2(n)
  const hasPaise = v % 1 !== 0
  return `₹${v.toLocaleString('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  })}`
}
