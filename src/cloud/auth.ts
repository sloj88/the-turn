import type { SupabaseClient } from '@supabase/supabase-js'

const callbackParams = ['code', 'error', 'error_code', 'error_description', 'sb_flow_id']

export function readAuthCallback(href: string) {
  const url = new URL(href)
  const hash = new URLSearchParams(url.hash.slice(1))
  const hashError = hash.has('error') || hash.has('error_code')
  const queryError = url.searchParams.has('error') || url.searchParams.has('error_code')
  const code = url.searchParams.get('code')
  if (!url.searchParams.has('code') && !queryError && !hashError) return null

  const flowId = url.searchParams.get('sb_flow_id')
  for (const param of callbackParams) url.searchParams.delete(param)
  if (hashError) url.hash = ''
  return { code, flowId, failed: queryError || hashError || !code, cleanUrl: url.href }
}

export function commissionerAuth(client: SupabaseClient) {
  let restore: ReturnType<typeof restoreSession> | undefined

  async function restoreSession() {
    const callback = readAuthCallback(window.location.href)
    if (callback) {
      window.history.replaceState(window.history.state, '', callback.cleanUrl)
      if (callback.failed || !callback.code) {
        throw new Error('This sign-in link could not be used. Request a new link and open it in this browser.')
      }
      const options = callback.flowId ? { flowId: callback.flowId } : undefined
      const { data, error } = await client.auth.exchangeCodeForSession(callback.code, options)
      if (error) throw error
      return data.session
    }
    const { data, error } = await client.auth.getSession()
    if (error) throw error
    return data.session
  }

  return {
    restoreSession() {
      restore ??= restoreSession().finally(() => { restore = undefined })
      return restore
    },
    async sendMagicLink(email: string) {
      const emailRedirectTo = new URL(import.meta.env.BASE_URL, window.location.origin).href
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo },
      })
      if (error) throw error
    },
    async signOut() {
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
    },
  }
}
