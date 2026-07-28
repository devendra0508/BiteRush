import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { FullPageSpinner } from '../ui/Spinner'

/**
 * The lock on every screen.
 *
 * - Not logged in           -> bounced to /login (and brought back afterwards)
 * - Logged in, wrong role   -> bounced to their own side of the app
 * - `role` left out         -> any logged in user is fine
 *
 * This is half of the role separation. The other half lives in the database
 * (Row Level Security), so even a buggy screen cannot read the wrong data.
 */
export default function ProtectedRoute({ role, children }) {
  const { session, profile, loading } = useAuth()
  const location = useLocation()

  // Still checking who is logged in — wait rather than flashing the login screen.
  if (loading) return <FullPageSpinner />

  // No session, or a session whose profile has gone missing — either way
  // the only safe screen is the login page. (Never sit on a spinner here:
  // AuthContext has already settled on a yes or a no by this point.)
  if (!session || !profile) {
    // Remember where they were heading, so login can send them straight back.
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }

  if (role && profile.role !== role) {
    return <Navigate to={profile.role === 'owner' ? '/owner' : '/'} replace />
  }

  return children
}
