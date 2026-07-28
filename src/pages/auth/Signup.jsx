import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import {
  clean,
  friendlyError,
  isIndianPhone,
  isSaneName,
  passwordProblem,
  timesLeaked,
} from '../../lib/validate'
import Button from '../../components/ui/Button'
import Logo from '../../components/ui/Logo'
import Input from '../../components/ui/Input'

/**
 * The two account types, shown as big tappable cards.
 * This choice is permanent — one account is either a customer or an owner,
 * never both, and the two sides of the app never overlap.
 */
const ROLES = [
  {
    value: 'customer',
    emoji: '🍽️',
    title: "I'm a Customer",
    blurb: 'Browse restaurants, split bills, rescue food',
  },
  {
    value: 'owner',
    emoji: '🧑‍🍳',
    title: "I'm a Restaurant Owner",
    blurb: 'List your menu and manage incoming orders',
  },
]

export default function Signup() {
  const { signUp, session, profile } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next') || '/'

  const [role, setRole] = useState('customer')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    // Checked here for fast feedback; the database checks the same things
    // again, where nobody can edit the rules.
    if (!isSaneName(fullName)) {
      setError('Please enter your name (at least 2 characters).')
      return
    }
    if (!isIndianPhone(phone)) {
      setError('Enter a 10-digit Indian mobile number, starting 6–9.')
      return
    }
    const pwProblem = passwordProblem(password)
    if (pwProblem) {
      setError(pwProblem)
      return
    }

    setBusy(true)

    // Reject passwords that have already appeared in a public breach.
    // (The password itself never leaves this device — see timesLeaked.)
    const leaked = await timesLeaked(password)
    if (leaked > 0) {
      setError(
        `That password has appeared in ${leaked.toLocaleString('en-IN')} data breaches. ` +
          'Please pick a different one.',
      )
      setBusy(false)
      return
    }

    try {
      await signUp({
        email: email.trim(),
        password,
        fullName: clean(fullName, 80),
        phone: clean(phone, 20),
        role,
      })
      // Restaurant owners go to their dashboard; everyone else carries on
      // to wherever they were heading.
      navigate(role === 'owner' ? '/owner' : next, { replace: true })
    } catch (err) {
      setError(friendlyError(err, 'Could not create your account. Please try again.'))
      setBusy(false)
    }
  }

  // Already signed in? Send them to their own side of the app.
  if (session && profile) {
    return <Navigate to={profile.role === 'owner' ? '/owner' : '/'} replace />
  }

  return (
    <div className="min-h-dvh bg-cream px-6 py-8">
      <Link
        to="/login"
        aria-label="Back to login"
        className="tap flex h-10 w-10 items-center justify-center rounded-full bg-white text-lg font-bold text-ink shadow-[var(--shadow-soft)]"
      >
        ←
      </Link>

      <div className="mx-auto mt-10 w-full max-w-sm animate-rise">
        <div className="mb-4">
          <Logo size="lg" />
        </div>
        <h1 className="text-4xl leading-tight text-ink">Shuru karein?</h1>
        <p className="mt-3 text-[15px] text-ink-soft">
          Create your account. Takes about thirty seconds.
        </p>

        {/* Role picker */}
        <div className="mt-8 space-y-3">
          {ROLES.map((r) => {
            const selected = role === r.value
            return (
              <button
                key={r.value}
                type="button"
                onClick={() => setRole(r.value)}
                className={`tap flex w-full items-center gap-4 rounded-[20px] border-2 p-4 text-left
                  ${
                    selected
                      ? 'border-brand bg-brand-wash'
                      : 'border-ink/10 bg-white hover:border-ink/20'
                  }`}
              >
                <span className="text-2xl">{r.emoji}</span>
                <span className="flex-1">
                  <span className="block font-semibold text-ink">{r.title}</span>
                  <span className="block text-xs text-ink-soft">{r.blurb}</span>
                </span>
                <span
                  className={`h-5 w-5 shrink-0 rounded-full border-2 ${
                    selected ? 'border-brand bg-brand' : 'border-ink/25'
                  }`}
                />
              </button>
            )
          })}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Input
            label="Your name"
            required
            placeholder="Ashutosh"
            maxLength={80}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <Input
            label="Phone"
            type="tel"
            required
            placeholder="98765 43210"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Input
            label="Email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Password"
            type="password"
            required
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && (
            <p className="rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
          )}

          <Button type="submit" variant="brand" size="lg" full loading={busy}>
            Create account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-soft">
          Already have an account?{' '}
          <Link
            to={`/login${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`}
            className="font-semibold text-brand underline underline-offset-4"
          >
            Log in
          </Link>
        </p>
      </div>
    </div>
  )
}
