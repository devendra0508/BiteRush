/**
 * Input checks and friendly error messages.
 *
 * Two jobs:
 *   1. Catch bad input before it is sent (fast feedback for the customer).
 *   2. Turn technical database errors into something a human can read —
 *      a raw error like 'new row violates row-level security policy for
 *      table "orders"' tells an attacker how the system is built, and
 *      tells an ordinary person nothing at all.
 *
 * These are the FIRST line of defence only. The database enforces the same
 * rules again on the server, where nobody can edit them.
 */

/** Indian mobile: 10 digits starting 6–9, with or without +91 and spaces. */
export function isIndianPhone(value = '') {
  const digits = String(value).replace(/[^\d]/g, '')
  const local = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits
  return /^[6-9]\d{9}$/.test(local)
}

/** A name that is a name: not blank, not a paragraph. */
export function isSaneName(value = '', max = 80) {
  const clean = String(value).trim()
  return clean.length >= 2 && clean.length <= max
}

/** Passwords: eight characters is the modern floor. */
export function passwordProblem(value = '') {
  if (value.length < 8) return 'Password must be at least 8 characters.'
  if (/^\d+$/.test(value)) return 'Use letters as well as numbers.'
  return null
}

/**
 * Has this password already leaked in a data breach?
 *
 * Uses Have I Been Pwned — the same service Supabase's paid "leaked password
 * protection" uses — but called straight from here, so it costs nothing.
 *
 * The password NEVER leaves this device. We scramble it (SHA-1), send only
 * the first FIVE characters of that scramble, and get back every leaked
 * hash starting with those five. The matching happens here, on the phone.
 * That trick is called k-anonymity: the service cannot tell which password
 * we asked about, or even whether we found a match.
 *
 * Returns the number of times it has been seen in breaches (0 = never).
 * If the service cannot be reached we return 0 — a network problem must
 * never stop somebody signing up.
 */
export async function timesLeaked(password) {
  try {
    const bytes = new TextEncoder().encode(password)
    const digest = await crypto.subtle.digest('SHA-1', bytes)
    const hash = [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()

    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`)
    if (!res.ok) return 0

    const suffix = hash.slice(5)
    for (const line of (await res.text()).split('\n')) {
      const [candidate, count] = line.trim().split(':')
      if (candidate === suffix) return Number(count) || 0
    }
    return 0
  } catch {
    return 0
  }
}

/** Money the customer types: a positive, sensible number of rupees. */
export function isSaneAmount(value, { min = 1, max = 100000 } = {}) {
  const n = Number(value)
  return Number.isFinite(n) && n >= min && n <= max
}

/** Whole numbers of plates. */
export function isSaneQty(value, { max = 50 } = {}) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= max
}

/** Rescue discounts live between 1% and 90%. */
export function isSaneDiscount(value) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 90
}

/** Trim, collapse runaway whitespace, and cap the length. */
export function clean(value = '', max = 200) {
  return String(value).replace(/\s+/g, ' ').trim().slice(0, max)
}

/**
 * Turn any thrown error into a sentence worth showing someone.
 * Anything we do not recognise becomes a generic apology — technical
 * detail goes to the console for us, never to the screen.
 */
export function friendlyError(err, fallback = 'Something went wrong. Please try again.') {
  const raw = (typeof err === 'string' ? err : (err?.message ?? '')).trim()

  // Some failures arrive with a message that says nothing at all — Supabase
  // sends the literal string "{}" when its own email sending breaks. Never
  // put that in front of a person.
  const meaningless = !raw || raw === '[object Object]' || !/[a-z]{3}/i.test(raw)
  if (meaningless) {
    if (import.meta.env.DEV) console.debug('[hidden error]', err)
    return fallback
  }

  // Known auth problems, said in plain words.
  const known = [
    [/sending (confirmation|recovery|magic link) email|AuthRetryableFetch/i,
      'We could not send the email just now. Please try again in a minute.'],
    [/email not confirmed/i,
      'Please verify your email first — check your inbox for the code.'],
    [/invalid login credentials/i, 'Wrong email or password.'],
    [/user already registered|already been registered/i,
      'That email already has an account. Try logging in.'],
    [/only request this after|rate limit|too many requests/i,
      'Too many attempts. Please wait a minute and try again.'],
    [/token has expired|invalid.*(otp|token)|expired/i,
      'That code has expired. Ask for a new one.'],
    [/password.*(short|least)/i, 'Password must be at least 8 characters.'],
    [/network|fetch failed|failed to fetch/i,
      'No internet connection. Check your network and try again.'],
  ]
  for (const [pattern, message] of known) {
    if (pattern.test(raw)) return message
  }

  // Messages our own database triggers raise are already written for humans.
  const ours = [
    'closed right now',
    'sold out',
    'no longer on the menu',
    'different restaurant',
    'cannot be changed',
    'already finished',
    'one step at a time',
    'not been paid for yet',
    'add up',
    'Rs 500 or more',
    'nothing in it',
    'between 1 and 50',
    'no longer be changed',
    'does not exist',
    'already paid',
    'was cancelled',
    'ran out',
    'not your order',
    'log in',
  ]
  if (ours.some((phrase) => raw.includes(phrase))) return raw

  // Anything mentioning the plumbing gets replaced.
  const leaky = /row-level security|violates|constraint|relation |column |jwt|token|supabase|postgres|duplicate key|syntax/i
  if (!raw || leaky.test(raw)) {
    if (import.meta.env.DEV) console.debug('[hidden error]', raw)
    return fallback
  }

  return raw
}
