import { useEffect, useState } from 'react'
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
import { EMAIL_OTP_LENGTH } from '../../lib/config'
import Button from '../../components/ui/Button'
import Logo from '../../components/ui/Logo'
import Input from '../../components/ui/Input'
import OtpInput from '../../components/ui/OtpInput'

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
  const { signUp, verifyEmailOtp, resendEmailOtp, session, profile } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next') || '/'

  // 'form' = filling in details, 'otp' = typing the code from the email
  const [step, setStep] = useState('form')

  const [role, setRole] = useState('customer')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // The six-digit code, and the countdown before "resend" wakes up.
  const [code, setCode] = useState('')
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  /** Step 2: check the code, then go wherever they were heading. */
  async function handleVerify(e) {
    e.preventDefault()
    if (code.length !== EMAIL_OTP_LENGTH || busy) return

    setBusy(true)
    setError('')
    try {
      await verifyEmailOtp({ email: email.trim(), token: code })
      navigate(role === 'owner' ? '/owner' : next, { replace: true })
    } catch (err) {
      setCode('')
      setError(
        friendlyError(err, 'That code is wrong or has expired. Check the email again.'),
      )
      setBusy(false)
    }
  }

  async function handleResend() {
    if (cooldown > 0) return
    setError('')
    try {
      await resendEmailOtp({ email: email.trim() })
      setCooldown(60)
    } catch (err) {
      setError(friendlyError(err, 'Could not send another code just yet. Wait a minute.'))
    }
  }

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
      const data = await signUp({
        email: email.trim(),
        password,
        fullName: clean(fullName, 80),
        phone: clean(phone, 20),
        role,
      })

      // Supabase hides whether an email is already registered by returning a
      // user with no identities. Say something useful without confirming it.
      if (data?.user && data.user.identities?.length === 0) {
        setError('That email may already have an account. Try logging in instead.')
        setBusy(false)
        return
      }

      // Email confirmation switched OFF in Supabase? Then we are already
      // logged in and there is no code to type.
      if (data?.session) {
        navigate(role === 'owner' ? '/owner' : next, { replace: true })
        return
      }

      // Otherwise the code is on its way — go and ask for it.
      setStep('otp')
      setCooldown(60)
      setBusy(false)
    } catch (err) {
      setError(friendlyError(err, 'Could not create your account. Please try again.'))
      setBusy(false)
    }
  }

  // Already signed in? Send them to their own side of the app.
  if (session && profile) {
    return <Navigate to={profile.role === 'owner' ? '/owner' : '/'} replace />
  }

  // ---------------------------------------------------------------
  // Step 2 — the code we just emailed
  // ---------------------------------------------------------------
  if (step === 'otp') {
    return (
      <div className="min-h-dvh bg-cream px-6 py-8">
        <button
          onClick={() => {
            setStep('form')
            setError('')
            setCode('')
          }}
          aria-label="Back"
          className="tap flex h-10 w-10 items-center justify-center rounded-full bg-white text-lg font-bold text-ink shadow-[var(--shadow-soft)]"
        >
          ←
        </button>

        <div className="mx-auto mt-10 w-full max-w-sm animate-rise">
          <div className="mb-4">
            <Logo size="lg" />
          </div>

          <h1 className="text-4xl leading-tight text-ink">Check your email 📬</h1>
          <p className="mt-3 text-[15px] text-ink-soft">
            We sent a {EMAIL_OTP_LENGTH}-digit code to <strong className="text-ink">{email}</strong>. Enter it
            below to finish creating your account.
          </p>

          <form onSubmit={handleVerify} className="mt-8">
            <OtpInput value={code} onChange={setCode} length={EMAIL_OTP_LENGTH} disabled={busy} />

            {error && (
              <p className="mt-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">
                {error}
              </p>
            )}

            <div className="mt-6">
              <Button
                type="submit"
                variant="brand"
                size="lg"
                full
                loading={busy}
                disabled={code.length !== EMAIL_OTP_LENGTH}
              >
                Verify &amp; create account
              </Button>
            </div>
          </form>

          <div className="mt-6 text-center text-sm text-ink-soft">
            {cooldown > 0 ? (
              <>Didn&apos;t get it? You can ask again in {cooldown}s.</>
            ) : (
              <>
                Didn&apos;t get it?{' '}
                <button
                  onClick={handleResend}
                  className="tap font-semibold text-brand underline underline-offset-4"
                >
                  Send another code
                </button>
              </>
            )}
            <p className="mt-2 text-xs text-ink-soft/80">
              Spam folder mein bhi dekh lena — sometimes it lands there.
            </p>
          </div>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------
  // Step 1 — the sign-up form
  // ---------------------------------------------------------------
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
