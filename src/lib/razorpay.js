import { supabase } from './supabase'

/**
 * Razorpay — the browser half of paying for an order.
 *
 * All this side does is open the payment window and pass the result back to
 * our Edge Function. The secret key, the amount, and the "was this genuine?"
 * check all live on the server, where a customer cannot reach them.
 */

const CHECKOUT_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'

/** The public half of the key pair. Missing until you add it to ".env". */
export const RAZORPAY_KEY_ID = import.meta.env.VITE_RAZORPAY_KEY_ID ?? ''

/** False until the keys are set up, so screens can hide the option politely. */
export const razorpayReady = Boolean(RAZORPAY_KEY_ID)

/** Add Razorpay's script to the page once, and remember that we did. */
let scriptPromise = null
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = CHECKOUT_SCRIPT
    tag.onload = () => resolve()
    tag.onerror = () => {
      scriptPromise = null
      reject(new Error('Could not reach Razorpay. Check your internet connection.'))
    }
    document.body.appendChild(tag)
  })

  return scriptPromise
}

/** Small helper: call our Edge Function and unwrap its reply. */
async function callFunction(body) {
  const { data, error } = await supabase.functions.invoke('razorpay', { body })

  // A non-200 reply arrives as an error, with the real message in the body.
  if (error) {
    let message = error.message
    try {
      const details = await error.context?.json()
      if (details?.error) message = details.error
    } catch {
      /* keep the original message */
    }
    throw new Error(message)
  }

  if (data?.error) throw new Error(data.error)
  return data
}

/**
 * Split Cart: make sure every person in this order has their own payment
 * link, and hand the rows back. Safe to call again — existing links are kept.
 */
export async function createSplitLinks(orderId) {
  return callFunction({ action: 'split-links', orderId })
}

/**
 * Ask Razorpay which of those links have actually been paid, and update the
 * order. This is what replaces anyone having to tick "paid" by hand.
 */
export async function syncSplitPayments(orderId) {
  return callFunction({ action: 'split-sync', orderId })
}

/**
 * "Is this order still alive?" — the server cancels it if its time to pay
 * has run out, and tells us the order's current status either way.
 */
export async function expireUnpaidOrder(orderId) {
  return callFunction({ action: 'expire', orderId })
}

/**
 * Pay for one order, start to finish.
 *
 *   1. ask our server to open a Razorpay order
 *   2. show Razorpay's payment window
 *   3. send the result back to our server to be verified
 *
 * Resolves when the payment is verified. Rejects if it fails, and rejects
 * with `.dismissed = true` if the customer simply closed the window.
 */
export async function payForOrder({ orderId, customer = {}, description = 'Bite-Rush order' }) {
  if (!razorpayReady) {
    throw new Error('Online payment is not set up yet. Add VITE_RAZORPAY_KEY_ID to your .env file.')
  }

  const created = await callFunction({ action: 'create', orderId })
  await loadCheckout()

  return new Promise((resolve, reject) => {
    // A failed attempt keeps Razorpay's window open so the customer can try
    // another card — we just remember the reason in case they give up.
    let lastFailure = null

    const checkout = new window.Razorpay({
      key: created.keyId,
      order_id: created.razorpayOrderId,
      amount: created.amount,
      currency: created.currency,
      name: 'Bite-Rush',
      description,
      theme: { color: '#1B4332' },
      prefill: {
        name: customer.name ?? '',
        email: customer.email ?? '',
        contact: customer.phone ?? '',
      },
      // Razorpay calls this once the customer has paid.
      handler: async (response) => {
        try {
          await callFunction({
            action: 'verify',
            orderId,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          })
          resolve({ paid: true })
        } catch (err) {
          // Money may have moved but our check failed — never treat this
          // like a simple "didn't pay".
          err.verifyFailed = true
          reject(err)
        }
      },
      modal: {
        ondismiss: () => {
          const err = new Error(
            lastFailure ?? 'Payment window closed before paying.',
          )
          err.dismissed = true
          reject(err)
        },
      },
    })

    checkout.on('payment.failed', (event) => {
      // Do not reject here — the window is still open and they can retry.
      lastFailure = event?.error?.description ?? 'The payment did not go through.'
    })

    checkout.open()
  })
}
