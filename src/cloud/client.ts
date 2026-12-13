import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

export function getCloudClient(): SupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key?.startsWith('sb_publishable_')) return null

  try {
    client ??= createClient(url, key, {
      auth: { flowType: 'pkce', detectSessionInUrl: false },
    })
    return client
  } catch {
    return null
  }
}
