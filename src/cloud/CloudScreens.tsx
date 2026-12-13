import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Brand } from '../components/Brand'
import type { League } from '../domain/types'
import { CreateLeague, LeagueShell, type View } from '../LeagueViews'
import { commissionerAuth, readAuthCallback } from './auth'
import { cloudLeagueStore, type OwnedLeague } from './leagues'
import { readSharedLeagueHash, sharedLeagueHash } from './routes'

type Store = ReturnType<typeof cloudLeagueStore>
type Seasons = Awaited<ReturnType<Store['listOwned']>>

export function CloudPage({ title, onHome, children }: { title: string; onHome: () => void; children: ReactNode }) {
  return <main className="setup-page">
    <header className="setup-header"><Brand /><button className="text-button light" onClick={onHome}>Back home</button></header>
    <section className="setup cloud-page"><h1>{title}</h1>{children}</section>
  </main>
}

export function Commissioner({ client, seasonId, onNavigate, onHome }: {
  client: SupabaseClient; seasonId?: string; onNavigate: (seasonId?: string) => void; onHome: () => void
}) {
  const auth = useMemo(() => commissionerAuth(client), [client])
  const store = useMemo(() => cloudLeagueStore(client), [client])
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [hasCallback] = useState(() => Boolean(readAuthCallback(window.location.href)))

  useEffect(() => {
    let active = true
    const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
      if (event === 'INITIAL_SESSION') return
      setSession(next)
      if (next) setError('')
      if (event === 'SIGNED_OUT') setSent(false)
    })
    auth.restoreSession().then(next => {
      if (!active) return
      setSession(next)
      if (next && hasCallback && !window.location.hash) onNavigate()
    }).catch(() => {
      if (active) setError(hasCallback
        ? 'This sign-in link has expired or could not be used. Request a new link and open it in this browser.'
        : 'Could not check your session. Try signing in again.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false; subscription.unsubscribe() }
  }, [auth, client, hasCallback, onNavigate])

  async function signOut() {
    setError('')
    setSigningOut(true)
    try {
      await auth.signOut()
      setSession(null)
      setSent(false)
      onNavigate()
    } catch {
      setError('Could not sign out. Check your connection and try again.')
    } finally { setSigningOut(false) }
  }

  if (loading) return <CloudPage title="Commissioner sign-in" onHome={onHome}><p role="status">Checking your session…</p></CloudPage>
  if (session) {
    const signOutButton = <button className="text-button" disabled={signingOut} onClick={signOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
    const feedback = error && <p className="form-error" role="alert">{error}</p>
    return seasonId
      ? <OwnedSeason key={`${session.user.id}/${seasonId}`} store={store} seasonId={seasonId}
          onBack={() => onNavigate()} signOut={signOutButton} authFeedback={feedback} signingOut={signingOut} />
      : <LeagueDirectory key={session.user.id} store={store} email={session.user.email} onOpen={onNavigate}
          onHome={onHome} signOut={signOutButton} authFeedback={feedback} />
  }
  return <CloudPage title="Commissioner sign-in" onHome={onHome}>
    <form className="panel cloud-form" onSubmit={async event => {
      event.preventDefault()
      if (sending) return
      setError('')
      setSent(false)
      setSending(true)
      try {
        await auth.sendMagicLink(email)
        setSent(true)
      } catch {
        setError('Could not send a sign-in link. Check your email address and connection, then try again.')
      } finally { setSending(false) }
    }}>
      <p>Enter your email to manage a cloud league. Friends can view a shared league without an account.</p>
      <label>Email address<input type="email" required autoComplete="email" value={email} onChange={event => {
        setEmail(event.target.value)
        setSent(false)
      }} /></label>
      <button className="button gold" disabled={sending}>{sending ? 'Sending…' : sent ? 'Send another link' : 'Email me a sign-in link'}</button>
      {sent && <p className="success" role="status">Check your inbox and open the sign-in link in this browser.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  </CloudPage>
}

function LeagueDirectory({ store, email, onOpen, onHome, signOut, authFeedback }: {
  store: Store; email?: string; onOpen: (seasonId: string) => void; onHome: () => void; signOut: ReactNode; authFeedback: ReactNode
}) {
  const [seasons, setSeasons] = useState<Seasons>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [createError, setCreateError] = useState('')

  useEffect(() => {
    let active = true
    store.listOwned().then(data => { if (active) setSeasons(data) }).catch(() => {
      if (active) setError('Could not load your leagues. Check your connection and try again.')
    })
    return () => { active = false }
  }, [store, attempt])

  if (creating) return <CreateLeague cloud busy={saving} error={createError} onCancel={() => {
    setCreating(false)
    if (createError) {
      setSeasons(undefined)
      setAttempt(current => current + 1)
      setCreateError('')
    }
  }} onCreate={async league => {
    if (saving) return
    setSaving(true)
    setCreateError('')
    try {
      onOpen(await store.create(league))
    } catch {
      setCreateError('Could not confirm league creation. Return to your leagues and check the list before trying again.')
    } finally { setSaving(false) }
  }} />
  return <CloudPage title="Your cloud leagues" onHome={onHome}>
    <div className="cloud-toolbar">{email && <p>Signed in as {email}</p>}{signOut}</div>
    {authFeedback}
    {error ? <div role="alert"><p>{error}</p><button className="button quiet" onClick={() => {
      setError('')
      setAttempt(current => current + 1)
    }}>Try again</button></div> : seasons ? <>
      {seasons.length === 0 && <p>Create a league to start keeping scores with your friends.</p>}
      {seasons.length > 0 && <ul className="cloud-leagues">{seasons.map(season => <li key={season.season_id}>
        <button className="button quiet" onClick={() => onOpen(season.season_id)}>
          <strong>{season.league_name}</strong><span>{season.season_name}</span>
        </button>
      </li>)}</ul>}
      <div><button className="button gold" onClick={() => setCreating(true)}>Create cloud league</button></div>
    </> : <p role="status">Loading your leagues…</p>}
  </CloudPage>
}

function OwnedSeason({ store, seasonId, onBack, signOut, authFeedback, signingOut }: {
  store: Store; seasonId: string; onBack: () => void; signOut: ReactNode; authFeedback: ReactNode; signingOut: boolean
}) {
  const [owned, setOwned] = useState<OwnedLeague | null>()
  const [view, setView] = useState<View>('clubhouse')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [needsReload, setNeedsReload] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [showShare, setShowShare] = useState(false)
  const writing = useRef(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    store.loadOwned(seasonId).then(data => {
      if (!active) return
      setOwned(data)
      setNeedsReload(false)
    }).catch(() => {
      if (active) setError('Could not load the league. Check your connection and try again.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [attempt, seasonId, store])

  function reload() {
    setError('')
    setLoading(true)
    setAttempt(current => current + 1)
  }

  async function save(nightId: string, change: (revision: number) => Promise<number>) {
    if (!owned || writing.current || needsReload || signingOut) return false
    writing.current = true
    setSaving(true)
    setError('')
    let saved = false
    try {
      const revision = await change(owned.nightRevisions[nightId])
      saved = true
      const updated = await store.loadOwned(seasonId)
      if (!updated) throw new Error('Updated league unavailable')
      if (updated.nightRevisions[nightId] !== revision) {
        setNeedsReload(true)
        setError('Your changes were saved, and another edit followed. Reload for the latest scores and schedule.')
        return false
      }
      setOwned(updated)
      return true
    } catch (failure) {
      const conflict = (failure as { code?: string } | null)?.code === 'PT409'
      setNeedsReload(saved || conflict)
      setError(conflict ? 'This league night changed since you opened it. Reload before entering your changes again.'
        : saved ? 'Your changes were saved, but the updated league could not be loaded.'
          : 'Could not confirm the save. Check your connection. If a retry reports newer changes, reload the league.')
      return false
    } finally {
      writing.current = false
      setSaving(false)
    }
  }

  if (loading || !owned) return <CloudPage title="Cloud league" onHome={onBack}>
    {loading ? <p role="status">Loading league…</p> : <>
      <p role="alert">{error || 'This league is unavailable for the signed-in account.'}</p>
      {error && <div><button className="button quiet" onClick={reload}>Try again</button></div>}
    </>}
  </CloudPage>

  return <LeagueShell key={attempt} league={owned.league} label="Commissioner" view={view} onView={setView}
    onHome={onBack} busy={saving || needsReload || signingOut}
    notice={<><b>Cloud league</b><span>Saved scores and schedules are available on other devices.</span></>}
    controls={<>
      <button className="text-button light" disabled={saving || signingOut} onClick={() => setShowShare(current => !current)}>
        {showShare ? 'Close sharing' : 'Share league'}
      </button>
      <span className="cloud-shell-signout">{signOut}</span>
    </>}
    feedback={<>
      {authFeedback}
      {saving && <div className="cloud-feedback" role="status">Saving changes…</div>}
      {error && <div className="cloud-feedback form-error" role="alert">{error}{needsReload && <>
        {' '}<button className="text-button" onClick={reload}>Reload league</button>
      </>}</div>}
      {showShare && <Sharing store={store} seasonId={seasonId} enabled={owned.sharingEnabled}
        onChange={enabled => setOwned(current => current && { ...current, sharingEnabled: enabled })} />}
    </>}
    edit={{
      saveCourse: (id, course) => save(id, revision => store.updateNight(seasonId, id, revision, {
        course, date: owned.league.season.nights.find(night => night.id === id)?.date,
      })),
      saveSchedule: night => save(night.id, revision => store.updateNight(seasonId, night.id, revision, night)),
      saveResult: (id, result) => save(id, revision => store.recordResult(seasonId, id, revision, result)),
    }} />
}

function Sharing({ store, seasonId, enabled, onChange }: {
  store: Store; seasonId: string; enabled: boolean; onChange: (enabled: boolean) => void
}) {
  const cacheKey = `the-turn:share:${seasonId}`
  const [wasEnabled] = useState(enabled)
  const [token, setToken] = useState<string | null>(null)
  const [checking, setChecking] = useState(enabled)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    async function restore() {
      try {
        const saved = localStorage.getItem(cacheKey)
        if (!saved || !readSharedLeagueHash(`#/shared/${saved}`)) return
        const league = await store.loadShared(saved)
        if (active && league?.season.id === seasonId) setToken(saved)
      } catch {
        if (active) setMessage('Could not check the saved link on this device.')
      } finally { if (active) setChecking(false) }
    }
    if (wasEnabled) void restore()
    return () => { active = false }
  }, [cacheKey, seasonId, store, wasEnabled])

  async function change(next: boolean) {
    if (busy) return
    if (enabled && !window.confirm(next ? 'Replace the current link? The previous link will stop working.'
      : 'Revoke access? The current link will stop working.')) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const issued = await store.setSharing(seasonId, next)
      setToken(issued)
      onChange(Boolean(issued))
      try {
        if (issued) localStorage.setItem(cacheKey, issued)
        else localStorage.removeItem(cacheKey)
      } catch { /* Sharing works even if this browser cannot remember the link. */ }
      setMessage(issued ? 'The link is ready to share.' : 'The link has been revoked.')
    } catch {
      setError('Could not confirm the sharing change. Reopen the league to check its status.')
    } finally { setBusy(false) }
  }

  const link = token && new URL(import.meta.env.BASE_URL + sharedLeagueHash(token), window.location.origin).href
  return <section className="panel share-panel" aria-label="League sharing">
    <h2>Share league</h2>
    <p>{enabled ? 'Anyone with the link can view the scores, standings and schedule.' : 'This league is private. Enable a link to share it with your group.'}</p>
    {checking ? <p role="status">Checking your saved link…</p> : <>
      {link && <label>Share link<input readOnly value={link} onFocus={event => event.target.select()} /></label>}
      {enabled && !link && <p>This browser doesn’t have the current link. You can replace it with a new one.</p>}
      <div className="cloud-toolbar">
        {link ? <button className="button gold" onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            setMessage('Link copied.')
          } catch { setMessage('Select and copy the link above.') }
        }}>Copy link</button> : <button className="button gold" disabled={busy} onClick={() => change(true)}>
          {enabled ? 'Replace link' : 'Enable share link'}
        </button>}
        {enabled && <button className="button quiet" disabled={busy} onClick={() => change(false)}>Revoke link</button>}
      </div>
    </>}
    {busy && <p role="status">Updating sharing…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
  </section>
}

export function SharedLeague({ client, token, onHome }: { client: SupabaseClient; token: string | null; onHome: () => void }) {
  const [league, setLeague] = useState<League | null>()
  const [view, setView] = useState<View>('clubhouse')
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!token) return
    let active = true
    cloudLeagueStore(client).loadShared(token).then(data => { if (active) setLeague(data) }).catch(() => {
      if (active) setError('Could not load this league. Check your connection and try again.')
    })
    return () => { active = false }
  }, [attempt, token, client])

  function refresh() {
    setError('')
    setLeague(undefined)
    setAttempt(current => current + 1)
  }

  if (!token || league === null) return <CloudPage title="Share link unavailable" onHome={onHome}>
    <p>This link is invalid or has been revoked. Ask your commissioner for a current link.</p>
  </CloudPage>
  if (!league) return <CloudPage title="Shared league" onHome={onHome}>
    {error ? <div role="alert"><p>{error}</p><button className="button quiet" onClick={refresh}>Try again</button></div>
      : <p role="status">Loading shared league…</p>}
  </CloudPage>
  return <LeagueShell league={league} label="Shared league" view={view} onView={setView} onHome={onHome}
    notice={<><b>Read-only access</b><span>Refresh to see the latest scores and schedule.</span></>}
    controls={<button className="text-button light" onClick={refresh}>Refresh league</button>} />
}
