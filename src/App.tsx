import { useCallback, useEffect, useState } from 'react'
import { Brand } from './components/Brand'
import { Commissioner, SharedLeague, CloudPage } from './cloud/CloudScreens'
import { getCloudClient } from './cloud/client'
import { readAuthCallback } from './cloud/auth'
import { readSharedLeagueHash } from './cloud/routes'
import { CreateLeague, LeagueShell, type View } from './LeagueViews'
import { createDemoLeague, updateNightCourse } from './data'
import type { League, LeagueNight } from './domain/types'
import { leagueStore } from './persistence'

export default function App() {
  const [client] = useState(getCloudClient)
  const [hash, setHash] = useState(() => window.location.hash)
  const [authCallback, setAuthCallback] = useState(() => Boolean(readAuthCallback(window.location.href)))
  useEffect(() => {
    const update = () => { setHash(window.location.hash); setAuthCallback(false) }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  const home = () => {
    setAuthCallback(false)
    window.location.hash = ''
    setHash('')
  }
  const openCommissioner = useCallback((seasonId?: string) => {
    setAuthCallback(false)
    const next = seasonId ? `#/commissioner/${seasonId}` : '#/commissioner'
    window.location.hash = next
    setHash(next)
  }, [])
  const commissioner = /^#\/commissioner(?:\/([^/]+))?$/.exec(hash)
  const shared = /^#\/shared(?:\/|$)/.test(hash)
  if (shared || commissioner || authCallback) {
    if (!client) return <CloudPage onHome={home} title="Cloud leagues unavailable">
      <p>Cloud access is not configured here. You can still use the demo or your local league.</p>
    </CloudPage>
    if (shared) return <SharedLeague key={hash} client={client} token={readSharedLeagueHash(hash)} onHome={home} />
    return <Commissioner client={client} seasonId={commissioner?.[1]} onHome={home} onNavigate={openCommissioner} />
  }

  return <LocalLeague onCloud={client ? openCommissioner : undefined} />
}

function LocalLeague({ onCloud }: { onCloud?: () => void }) {
  const [mode, setMode] = useState<'landing' | 'create' | 'league'>('landing')
  const [view, setView] = useState<View>('clubhouse')
  const [league, setLeague] = useState<League | null>(null)
  const [isDemo, setIsDemo] = useState(false)

  function open(next: League, demo: boolean) {
    setLeague(next)
    setIsDemo(demo)
    setMode('league')
    setView('clubhouse')
  }
  function openDemo(reset = false) {
    const demo = reset ? createDemoLeague() : leagueStore.loadDemo() ?? createDemoLeague()
    leagueStore.saveDemo(demo)
    open(demo, true)
  }
  function save(next: League) {
    if (isDemo) leagueStore.saveDemo(next); else leagueStore.saveUser(next)
    setLeague(next)
    return true
  }
  function replaceNight(id: string, update: (night: LeagueNight) => LeagueNight) {
    if (!league) return false
    const nights = league.season.nights.map(night => night.id === id ? update(night) : night)
    return save({ ...league, season: { ...league.season, nights } })
  }

  if (mode === 'landing') return <Landing onCloud={onCloud} onCreate={() => {
    const saved = leagueStore.loadUser()
    if (saved) open(saved, false)
    else setMode('create')
  }} onDemo={() => openDemo()} hasLeague={Boolean(leagueStore.loadUser())} />
  if (mode === 'create') return <CreateLeague onCancel={() => setMode(league ? 'league' : 'landing')} onCreate={created => {
    if (leagueStore.loadUser() && !window.confirm('Replace your existing league? Its scores and schedule will be permanently lost from this browser.')) return
    leagueStore.saveUser(created)
    open(created, false)
  }} />
  if (!league) return null
  return <LeagueShell league={league} label={isDemo ? 'Demo league' : 'My league'} view={view} onView={setView}
    onHome={() => { setMode('landing'); setLeague(null) }}
    notice={<><b>Saved in this browser</b><span>League data is local and does not sync across devices.</span></>}
    controls={isDemo ? <button className="text-button light" onClick={() => {
      if (window.confirm('Reset the demo league? Changes to demo scores and schedule will be lost.')) openDemo(true)
    }}>Reset demo</button> : <button className="text-button light" onClick={() => setMode('create')}>Replace league</button>}
    edit={{
      saveCourse: (id, course) => save(updateNightCourse(league, id, course)),
      saveSchedule: updated => replaceNight(updated.id, () => updated),
      saveResult: (id, result) => replaceNight(id, night => ({
        ...night, result: { ...result, finalizedAt: night.result?.finalizedAt ?? new Date().toISOString() },
      })),
    }} />
}

function Landing({ onCreate, onDemo, hasLeague, onCloud }: { onCreate: () => void; onDemo: () => void; hasLeague: boolean; onCloud?: () => void }) {
  return <main className="landing">
    <header className="landing-nav"><Brand /><span className="eyebrow">OPEN SOURCE · LOCAL FIRST</span></header>
    <section className="hero">
      <div className="hero-copy"><p className="kicker">The friendly league companion</p><h1>Your league.<br /><em>Your rules.</em></h1>
        <p className="hero-lines">A little golf.<br />A little competition.<br />A whole lot of good times.</p>
        <div className="hero-actions"><button className="button gold" onClick={onCreate}>{hasLeague ? 'Continue your league' : 'Create your league'}</button><button className="button ghost" onClick={onDemo}>Explore a demo league</button></div>
        {onCloud && <button className="text-button light cloud-entry" onClick={onCloud}>Commissioner sign-in</button>}
        <p className="aside-copy">Questionable golf skills welcome.</p>
      </div>
      <div className="hero-card" aria-label="League night scorecard preview">
        <div className="card-top"><span>LEAGUE NIGHT 04</span><span>9 HOLES</span></div>
        <div className="flag-scene"><Brand compact /><div><strong>THE TURN</strong><small>at Pine & Iron Club</small></div></div>
        <div className="tee-sheet"><div><span>7:10</span><b>MAYA + CAL</b></div><div><span>7:20</span><b>THEO + NORA</b></div></div>
        <blockquote>“Par is a suggestion.”</blockquote>
      </div>
    </section>
    <footer className="landing-footer"><span>Free forever. Built for your foursome—or more.</span><span>Local leagues stay in this browser.</span></footer>
  </main>
}
