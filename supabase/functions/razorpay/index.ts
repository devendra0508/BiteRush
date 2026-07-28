// ============================================================
// Razorpay — the server half of paying for an order.
//
// This code runs on Supabase's servers, NOT in the browser. That matters:
// it is the only place the Razorpay KEY SECRET exists. The browser only ever
// sees the Key ID, which is public by design.
//
// It does two jobs:
//   action: 'create'  -> ask Razorpay to open a payment for this order
//   action: 'verify'  -> check the payment really happened, then mark it paid
//
// The amount is always read from OUR database, never from the browser, so a
// customer cannot edit the price on the way through.
// ============================================================

import { createClient } from 'npm:@supabase/supabase-js@2'

const RAZORPAY_ORDERS = 'https://api.razorpay.com/v1/orders'
const RAZORPAY_LINKS = 'https://api.razorpay.com/v1/payment_links'

/** An online order gets this long to be paid before it cancels itself. */
const PAYMENT_WINDOW_MS = 15 * 60 * 1000

/** Has this order's chance to pay run out? */
function paymentExpired(order: {
  status: string
  payment_method: string
  payment_status: string
  created_at: string
}) {
  if (order.payment_method === 'cod') return false
  if (order.payment_status === 'paid') return false
  if (order.status !== 'placed') return false
  return Date.now() - new Date(order.created_at).getTime() > PAYMENT_WINDOW_MS
}

/** Lets the browser call this function from a different address. */
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

/**
 * Razorpay signs its reply with your secret key. We recreate that signature
 * here: if ours matches theirs, the payment is genuine and untampered.
 */
async function signatureFor(payload: string, secret: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signed = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  return [...new Uint8Array(signed)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const keyId = Deno.env.get('RAZORPAY_KEY_ID')
  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET')

  if (!keyId || !keySecret) {
    return json(
      { error: 'Razorpay keys are not set on the server yet. See the README.' },
      500,
    )
  }

  try {
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return json({ error: 'Bad request.' }, 400)
    }

    const { action, orderId } = body as { action?: unknown; orderId?: unknown }

    // Only these four things can be asked of this function.
    const ALLOWED = ['create', 'verify', 'split-links', 'split-sync', 'expire']
    if (typeof action !== 'string' || !ALLOWED.includes(action)) {
      return json({ error: 'Unknown request.' }, 400)
    }

    // An order id is always a UUID — reject anything else before it
    // ever reaches the database.
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (typeof orderId !== 'string' || !UUID.test(orderId)) {
      return json({ error: 'That order reference is not valid.' }, 400)
    }

    // ---- Who is asking? ----
    // We run this query as the logged-in user, so a fake user id gets nowhere.
    const asUser = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
    )

    const {
      data: { user },
    } = await asUser.auth.getUser()

    if (!user) return json({ error: 'Please log in and try again.' }, 401)

    // For writing we use the service role, which is allowed past Row Level
    // Security — that is why every check above had to pass first.
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data: orderRow, error: orderError } = await admin
      .from('orders')
      .select(
        'id, customer_id, total, status, payment_method, payment_status, razorpay_order_id, is_split, created_at',
      )
      .eq('id', orderId)
      .maybeSingle()

    if (orderError) return json({ error: orderError.message }, 500)
    if (!orderRow) return json({ error: 'That order does not exist.' }, 404)
    if (orderRow.customer_id !== user.id) return json({ error: 'That is not your order.' }, 403)

    // From here on the order definitely exists.
    const order = orderRow

    /** How many people in a split have already paid their share? */
    async function paidShareCount() {
      const { count } = await admin
        .from('split_payments')
        .select('id', { count: 'exact', head: true })
        .eq('order_id', order.id)
        .eq('is_paid', true)
      return count ?? 0
    }

    /** Cancel the order because its payment never arrived. */
    async function cancelForNonPayment() {
      await admin.from('orders').update({ status: 'cancelled' }).eq('id', order.id)
    }

    /**
     * Shared gate for anything that starts a payment: a cancelled order can
     * never be paid, and an expired one is cancelled on the spot.
     * (A split where someone HAS paid is left alone — their money is real.)
     */
    async function refuseIfDead() {
      if (order.status === 'cancelled') {
        return json({ error: 'This order was cancelled.' }, 409)
      }
      if (paymentExpired(order)) {
        if (!order.is_split || (await paidShareCount()) === 0) {
          await cancelForNonPayment()
          return json(
            { error: 'Time to pay ran out, so this order was cancelled. Order afresh — nothing was charged.' },
            409,
          )
        }
      }
      return null
    }

    // ------------------------------------------------------------
    // CREATE — open a payment on Razorpay's side
    // ------------------------------------------------------------
    if (action === 'create') {
      if (order.payment_status === 'paid') {
        return json({ error: 'This order is already paid.' }, 409)
      }

      const dead = await refuseIfDead()
      if (dead) return dead

      // The total is written by the database from real menu prices, so it
      // can be trusted — but an empty order must never reach Razorpay.
      if (!(Number(order.total) > 0)) {
        return json({ error: 'This order has nothing in it.' }, 400)
      }

      // Razorpay counts in paise: Rs 249.50 is 24950.
      const amount = Math.round(Number(order.total) * 100)

      const res = await fetch(RAZORPAY_ORDERS, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount,
          currency: 'INR',
          // Razorpay only allows 40 characters here.
          receipt: String(order.id).slice(0, 40),
          notes: { reverse_order_id: order.id },
        }),
      })

      const created = await res.json()

      if (!res.ok) {
        return json(
          { error: created?.error?.description ?? 'Razorpay refused to start the payment.' },
          502,
        )
      }

      await admin
        .from('orders')
        .update({ razorpay_order_id: created.id, payment_status: 'pending' })
        .eq('id', order.id)

      return json({
        razorpayOrderId: created.id,
        amount: created.amount,
        currency: created.currency,
        keyId, // public half of the key pair — safe to send to the browser
      })
    }

    // ------------------------------------------------------------
    // VERIFY — did that payment really happen?
    // ------------------------------------------------------------
    if (action === 'verify') {
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = body

      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return json({ error: 'Payment details are incomplete.' }, 400)
      }

      // Guard against someone replaying another order's payment.
      if (order.razorpay_order_id && order.razorpay_order_id !== razorpayOrderId) {
        return json({ error: 'That payment belongs to a different order.' }, 400)
      }

      const expected = await signatureFor(
        `${razorpayOrderId}|${razorpayPaymentId}`,
        keySecret,
      )

      if (expected !== razorpaySignature) {
        await admin.from('orders').update({ payment_status: 'failed' }).eq('id', order.id)
        return json({ error: 'Payment could not be verified.' }, 400)
      }

      await admin
        .from('orders')
        .update({
          payment_status: 'paid',
          razorpay_payment_id: razorpayPaymentId,
          razorpay_order_id: razorpayOrderId,
        })
        .eq('id', order.id)

      return json({ paid: true })
    }

    // ------------------------------------------------------------
    // SPLIT LINKS — one Razorpay payment link per person
    //
    // Each friend pays only their own share. The link is a normal web page
    // they can open on their own phone, so nobody has to hand the phone
    // around or trust anyone to settle up later.
    // ------------------------------------------------------------
    if (action === 'split-links') {
      const dead = await refuseIfDead()
      if (dead) return dead

      const { data: rows, error: e } = await admin
        .from('split_payments')
        .select('*')
        .eq('order_id', order.id)
        .order('person_name')

      if (e) return json({ error: e.message }, 500)

      // The shares must cover the bill exactly — never less. Otherwise a
      // customer could pay Rs 1 towards a Rs 500 order and call it settled.
      const share = (rows ?? []).reduce((sum, r) => sum + Number(r.amount), 0)
      if (rows?.length && Math.abs(share - Number(order.total)) > 0.05) {
        return json(
          { error: 'The split does not add up to the bill. Open the cart and set it up again.' },
          409,
        )
      }

      const auth = `Basic ${btoa(`${keyId}:${keySecret}`)}`
      const splits = []

      for (const row of rows ?? []) {
        // Already has a link — leave it alone, links are not free to remake.
        if (row.razorpay_link_url) {
          splits.push(row)
          continue
        }

        const res = await fetch(RAZORPAY_LINKS, {
          method: 'POST',
          headers: { Authorization: auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: Math.round(Number(row.amount) * 100),
            currency: 'INR',
            accept_partial: false,
            description: `${row.person_name}'s share of a Bite-Rush order`,
            reminder_enable: false,
            notify: { sms: false, email: false },
            notes: { split_id: row.id, reverse_order_id: order.id },
          }),
        })

        const link = await res.json()

        if (!res.ok) {
          return json(
            { error: link?.error?.description ?? 'Razorpay refused to make the payment link.' },
            502,
          )
        }

        const { data: saved } = await admin
          .from('split_payments')
          .update({ razorpay_link_id: link.id, razorpay_link_url: link.short_url })
          .eq('id', row.id)
          .select()
          .single()

        splits.push(saved ?? row)
      }

      return json({ splits })
    }

    // ------------------------------------------------------------
    // SPLIT SYNC — ask Razorpay who has actually paid
    // ------------------------------------------------------------
    if (action === 'split-sync') {
      const { data: rows, error: e } = await admin
        .from('split_payments')
        .select('*')
        .eq('order_id', order.id)
        .order('person_name')

      if (e) return json({ error: e.message }, 500)

      const auth = `Basic ${btoa(`${keyId}:${keySecret}`)}`

      for (const row of rows ?? []) {
        if (row.is_paid || !row.razorpay_link_id) continue

        const res = await fetch(`${RAZORPAY_LINKS}/${row.razorpay_link_id}`, {
          headers: { Authorization: auth },
        })
        if (!res.ok) continue

        const link = await res.json()
        if (link.status !== 'paid') continue

        await admin
          .from('split_payments')
          .update({
            is_paid: true,
            paid_at: new Date().toISOString(),
            razorpay_payment_id: link.payments?.[0]?.payment_id ?? null,
          })
          .eq('id', row.id)
      }

      const { data: after } = await admin
        .from('split_payments')
        .select('*')
        .eq('order_id', order.id)
        .order('person_name')

      // The order counts as paid only once every share is in.
      const allPaid = (after?.length ?? 0) > 0 && after!.every((r) => r.is_paid)
      if (allPaid && order.payment_status !== 'paid') {
        await admin.from('orders').update({ payment_status: 'paid' }).eq('id', order.id)
      }

      // Nobody paid anything and time ran out? The order cancels itself.
      let orderStatus = order.status
      if (!allPaid && paymentExpired(order) && !after?.some((r) => r.is_paid)) {
        await cancelForNonPayment()
        orderStatus = 'cancelled'
      }

      return json({ splits: after ?? [], allPaid, orderStatus })
    }

    // ------------------------------------------------------------
    // EXPIRE — the tracking screen asking "is this order still alive?"
    // ------------------------------------------------------------
    if (action === 'expire') {
      if (order.status === 'cancelled') return json({ status: 'cancelled' })

      if (paymentExpired(order)) {
        if (!order.is_split || (await paidShareCount()) === 0) {
          await cancelForNonPayment()
          return json({ status: 'cancelled' })
        }
      }
      return json({ status: order.status })
    }

    return json({ error: `Unknown action "${action}".` }, 400)
  } catch (err) {
    return json({ error: (err as Error).message ?? 'Something went wrong.' }, 500)
  }
})
