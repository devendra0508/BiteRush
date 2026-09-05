import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Holds "who is logged in" for the whole app, so any screen can ask
 * for the current user without passing it down through every component.
 *
 * `session` = the raw login session from Supabase (or null if logged out)
 * `profile` = the matching row from our `profiles` table (has the role)
 * `loading` = true while we are still checking, so screens can wait
 */
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  /**
   * Fetch the profile row (role, name, phone) for a logged in user.
   *
   * A brand new signup can arrive here a split second before the database
   * trigger has finished making the row, so we give it one second chance.
   */
  async function loadProfile(userId, { retry = true } = {}) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      return null
    }

    if (!data && retry) {
      await new Promise((r) => setTimeout(r, 700))
      return loadProfile(userId, { retry: false })
    }

    return data ?? null
  }

  /**
   * Settle on one answer: either a logged-in user WITH their profile, or
   * logged out. Never a half state.
   *
   * If a session exists but the profile has vanished — the account was
   * deleted in the Supabase dashboard, or the database was rebuilt — the
   * session is dead. We throw it away instead of waiting forever.
   */
  async function applySession(newSession, isActive) {
    try {
      if (!newSession) {
        if (!isActive()) return
        setSession(null)
        setProfile(null)
        return
      }

      const me = await loadProfile(newSession.user.id)
      if (!isActive()) return

      if (!me) {
        await supabase.auth.signOut()
        if (!isActive()) return
        setSession(null)
        setProfile(null)
        return
      }

      setSession(newSession)
      setProfile(me)
    } catch {
      // Offline, or Supabase unreachable. Better to show the login screen
      // than to leave someone staring at a spinner forever.
      if (!isActive()) return
      setSession(null)
      setProfile(null)
    } finally {
      if (isActive()) setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const isActive = () => active

    // 1. On first load, check whether the user is already logged in.
    supabase.auth.getSession().then(({ data }) => applySession(data.session, isActive))

    // 2. Then keep listening for logins/logouts happening later.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) =>
      applySession(newSession, isActive),
    )

    return () => {
      active = false
      subscription.unsubscribe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Create a new account. `role` is 'owner' or 'customer'. */
  async function signUp({ email, password, fullName, phone, role }) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // These get read by the database trigger that creates the profile row.
        data: { full_name: fullName, phone, role },
      },
    })
    if (error) throw error
    return data
  }

  /**
   * Check the six-digit code from the sign-up email.
   * On success Supabase logs the person straight in.
   */
  async function verifyEmailOtp({ email, token }) {
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'signup',
    })
    if (error) throw error
    return data
  }

  /** Send the sign-up code again. */
  async function resendEmailOtp({ email }) {
    const { error } = await supabase.auth.resend({ type: 'signup', email })
    if (error) throw error
  }

  /** Log in with an existing account. */
  async function signIn({ email, password }) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  }

  /** Log out. */
  async function signOut() {
    await supabase.auth.signOut()
    setProfile(null)
  }

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    role: profile?.role ?? null,
    isOwner: profile?.role === 'owner',
    isCustomer: profile?.role === 'customer',
    loading,
    signUp,
    verifyEmailOtp,
    resendEmailOtp,
    signIn,
    signOut,
    refreshProfile: async () => {
      if (session) setProfile(await loadProfile(session.user.id))
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/** Shortcut so screens can just call `useAuth()`. */
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
