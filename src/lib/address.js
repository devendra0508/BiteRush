/**
 * Address helpers.
 *
 * An address is stored in parts — flat, street, locality — because that is
 * how a delivery partner reads it. These put the parts back together for
 * showing on screen.
 */

/** "D39, Aamra Estate Colony, Kolar Rd, Bhopal" */
export function formatAddress(a) {
  if (!a) return ''
  return [a.building, a.street, a.area].filter((p) => p && p.trim()).join(', ')
}

/** The short version, for the one-line summary on the checkout screen. */
export function shortAddress(a) {
  if (!a) return ''
  return [a.building, a.street].filter((p) => p && p.trim()).join(', ') || (a.area ?? '')
}

/** The icon that goes with a saved address, chosen from its name. */
export function addressIcon(label = '') {
  const l = label.toLowerCase()
  if (l.includes('home') || l.includes('house') || l.includes('ghar')) return '🏠'
  if (l.includes('work') || l.includes('office')) return '💼'
  return '📍'
}
