/** A short, human-readable reference for one order — shown on receipts. */
export function orderRef(orderId) {
  return `BITE${String(orderId).replace(/-/g, '').slice(0, 10).toUpperCase()}`
}
