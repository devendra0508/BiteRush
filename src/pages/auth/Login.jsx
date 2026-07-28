import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { friendlyError } from '../../lib/validate'
import { FullPageSpinner } from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'
import Logo from '../../components/ui/Logo'
import Input from '../../components/ui/Input'

/**
 * The front door. Nobody sees any part of the app before this screen —
 * so after a successful login we send people to the side of the app that
 * matches their account: owners to their dashboard, customers to the feed.
 */
export default function Login() {
  const { signIn, session, profile, loading } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  // Where to go after logging in, e.g. /login?next=/checkout
  const next = params.get('next') || '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { user } = await signIn({ email, password })

      // Look up the role straight away — waiting for the context to catch up
      // would flash the wrong screen for a moment.
      const { data: me } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle()

      navigate(me?.role === 'owner' ? '/owner' : next, { replace: true })
    } catch (err) {
      setError(friendlyError(err, 'Wrong email or password. Please try again.'))
      setBusy(false)
    }
  }

  // Already logged in? Don't show the login screen at all.
  if (loading) return <FullPageSpinner />
  if (session && profile) {
    return <Navigate to={profile.role === 'owner' ? '/owner' : '/'} replace />
  }

  return (
    <div className="min-h-dvh bg-cream px-6 py-8">
      <div className="mx-auto mt-10 w-full max-w-sm animate-rise">
        <div className="mb-4">
          <Logo size="lg" />
        </div>
        <h1 className="text-4xl leading-tight text-ink">
          Wapas aa gaye.
          <br />
          Welcome back.
        </h1>
        <p className="mt-3 text-[15px] text-ink-soft">
          {next === '/checkout'
            ? 'Log in to place your order — your cart is saved.'
            : 'Log in to order, rescue food, and split bills with friends.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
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
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && (
            <p className="rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>
          )}

          <Button type="submit" variant="brand" size="lg" full loading={busy}>
            Log in
          </Button>
        </form>

        {/* New users need an obvious way in, not a small link */}
        <div className="mt-8 border-t border-ink/10 pt-6">
          <p className="mb-3 text-center text-sm text-ink-soft">Pehli baar aaye ho?</p>
          <Link to={`/signup${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`}>
            <Button variant="ghost" size="lg" full>
              Sign Up
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
