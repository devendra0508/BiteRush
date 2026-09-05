/**
 * App-wide settings, all in one place so they are easy to change later.
 */

/** How long an online order waits for its payment before cancelling itself. */
export const PAYMENT_WINDOW_MIN = 15

/**
 * How many digits are in the sign-up code emailed to new customers.
 *
 * This MUST match Supabase: dashboard -> Authentication -> Sign In / Providers
 * -> Email -> "Email OTP Length". Supabase allows 6 to 10; change it there and
 * change this number to the same value.
 */
export const EMAIL_OTP_LENGTH = 8

/** Flat delivery charge added to every order (in rupees). */
export const DELIVERY_FEE = 39

/** Tax added on top of the food subtotal, as a percentage. */
export const TAX_PCT = 5

/** The order statuses, in the order they happen, with friendly labels. */
export const ORDER_FLOW = [
  { value: 'placed', label: 'Placed', hint: 'Order mil gaya' },
  { value: 'preparing', label: 'Preparing', hint: 'Kitchen mein hai' },
  { value: 'out_for_delivery', label: 'Out for delivery', hint: 'Raaste mein' },
  { value: 'delivered', label: 'Delivered', hint: 'Pahunch gaya' },
]

/** Menu categories an owner can pick from.
 *  'main' vs 'side'/'drink' is what powers the Reverse Order combo finder. */
export const CATEGORIES = [
  { value: 'main', label: 'Main dish' },
  { value: 'side', label: 'Side' },
  { value: 'drink', label: 'Drink' },
  { value: 'dessert', label: 'Dessert' },
]

/** Map starts here when we do not know the user's location yet (central Delhi). */
export const DEFAULT_MAP_CENTER = { lat: 28.6139, lng: 77.209 }
