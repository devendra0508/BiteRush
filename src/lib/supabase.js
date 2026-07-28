import { createClient } from '@supabase/supabase-js'

/**
 * The single connection to your Supabase database.
 *
 * The two values come from the ".env" file in the project root.
 * Vite only exposes variables that start with "VITE_" to the browser,
 * which is why they are named that way.
 */
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// A clear error now beats a confusing blank screen later.
if (!url || !anonKey) {
  throw new Error(
    'Missing Supabase settings. Check that a ".env" file exists in the project ' +
      'root with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then restart "npm run dev".',
  )
}

export const supabase = createClient(url, anonKey, {
  auth: {
    // Keep the user logged in when they refresh or reopen the tab.
    persistSession: true,
    autoRefreshToken: true,
  },
})
