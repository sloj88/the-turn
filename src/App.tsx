import { useEffect, useState } from 'react'
import { Brand } from './components/Brand'
import { calculateStandings, hasValidScores, isNightComplete, previewNight } from './domain/scoring'
import { validateAssignments, validateTeamConfiguration } from './domain/rotation'
import type { ChampionshipDirection, League, LeagueNight, TeamAssignment } from './domain/types'
import { createDemoLeague, createLeague, defaultPoints, updateNightCourse } from './data'
import { MAX_HOLES, MAX_NIGHTS, parsePoint, placementError, validPoint, wholeNumberInRange } from './domain/validation'
import { leagueStore } from './persistence'

type View = 'clubhouse' | 'standings' | 'scorecard' | 'schedule'
type Mode = 'landing' | 'create' | 'league'

export default function App() {
  const [mode, setMode] = useState<Mode>('landing')
  const [view, setView] = useState<View>('clubhouse')
  const [league, setLeague] = useState<League | null>(null)
  const [isDemo, setIsDemo] = useState(false)

  function openDemo(reset = false) {
    const demo = reset ? createDemoLeague() : leagueStore.loadDemo() ?? createDemoLeague()
    leagueStore.saveDemo(demo); setLeague(demo); setIsDemo(true); setMode('league'); setView('clubhouse')
  }
  function openUser() {
    const saved = leagueStore.loadUser()
    if (saved) { setLeague(saved); setIsDemo(false); setMode('league'); setView('clubhouse') } else setMode('create')
  }
  function save(next: League) {
    setLeague(next)
    if (isDemo) leagueStore.saveDemo(next); else leagueStore.saveUser(next)
  }
  function home() { setMode('landing'); setLeague(null) }

  if (mode === 'landing') return <Landing onCreate={openUser} onDemo={() => openDemo()} hasLeague={Boolean(leagueStore.loadUser())} />
  if (mode === 'create') return <CreateLeague onCancel={() => setMode(league ? 'league' : 'landing')} onCreate={created => {
    if (leagueStore.loadUser() && !window.confirm('Replace your existing league? Its scores and schedule will be permanently lost from this browser.')) return
    leagueStore.saveUser(created)
    setLeague(created)
    setIsDemo(false)
    setMode('league')
    setView('clubhouse')
  }} />
  if (!league) return null
  return <LeagueShell league={league} isDemo={isDemo} view={view} onView={setView} onSave={save} onHome={home}
    onResetDemo={() => {
      if (window.confirm('Reset the demo league? Changes to demo scores and schedule will be lost.')) openDemo(true)
    }}
    onNewLeague={() => setMode('create')} />
}

function Landing({ onCreate, onDemo, hasLeague }: { onCreate: () => void; onDemo: () => void; hasLeague: boolean }) {
  return <main className="landing">
    <header className="landing-nav"><Brand /><span className="eyebrow">OPEN SOURCE · LOCAL FIRST</span></header>
    <section className="hero">
      <div className="hero-copy"><p className="kicker">The friendly league companion</p><h1>Your league.<br /><em>Your rules.</em></h1>
        <p className="hero-lines">A little golf.<br />A little competition.<br />A whole lot of good times.</p>
        <div className="hero-actions"><button className="button gold" onClick={onCreate}>{hasLeague ? 'Continue your league' : 'Create your league'}</button><button className="button ghost" onClick={onDemo}>Explore a demo league</button></div>
        <p className="aside-copy">Questionable golf skills welcome.</p>
      </div>
      <div className="hero-card" aria-label="League night scorecard preview">
        <div className="card-top"><span>LEAGUE NIGHT 04</span><span>9 HOLES</span></div>
        <div className="flag-scene"><Brand compact /><div><strong>THE TURN</strong><small>at Pine & Iron Club</small></div></div>
        <div className="tee-sheet"><div><span>7:10</span><b>MAYA + CAL</b></div><div><span>7:20</span><b>THEO + NORA</b></div></div>
        <blockquote>“Par is a suggestion.”</blockquote>
      </div>
    </section>
    <footer className="landing-footer"><span>Free forever. Built for your foursome—or more.</span><span>Data stays in this browser for v0.1.</span></footer>
  </main>
}

function CreateLeague({ onCancel, onCreate }: { onCancel: () => void; onCreate: (league: League) => void }) {
  const [leagueName, setLeagueName] = useState('Thursday Night League')
  const [seasonName, setSeasonName] = useState('2027 Season')
  const [names, setNames] = useState(['Player One', 'Player Two', 'Player Three', 'Player Four'])
  const [nights, setNights] = useState('9'); const [startDate, setStartDate] = useState('')
  const [individual, setIndividual] = useState(true); const [team, setTeam] = useState(true)
  const [holes, setHoles] = useState('9'); const [teamSize, setTeamSize] = useState('2')
  const [direction, setDirection] = useState<'lowest' | 'highest'>('lowest'); const [manual, setManual] = useState(false)
  const teamSizeNumber = Number(teamSize)
  const teamError = team ? validateTeamConfiguration(names.length, teamSizeNumber) : null
  const teamCount = team && !teamError ? names.length / teamSizeNumber : 0
  const [individualOverrides, setIndividualOverrides] = useState<Record<number, string>>({})
  const [teamOverrides, setTeamOverrides] = useState<Record<number, string>>({})
  const individualDraft = defaultPoints(names.length, 'individual', direction).map((point, index) => individualOverrides[index] ?? String(point))
  const teamDraft = defaultPoints(teamCount, 'team', direction).map((point, index) => teamOverrides[index] ?? String(point))
  const individualPoints = individualDraft.map(parsePoint)
  const teamPoints = teamDraft.map(parsePoint)
  const individualError = individual ? placementError(individualPoints, names.length, direction) : null
  const scrambleError = teamCount ? placementError(teamPoints, teamCount, direction) : null
  const nightsError = !wholeNumberInRange(Number(nights), 1, MAX_NIGHTS) && `Enter a whole number from 1 to ${MAX_NIGHTS}.`
  const holesError = !wholeNumberInRange(Number(holes), 1, MAX_HOLES) && `Enter a whole number from 1 to ${MAX_HOLES}.`
  const setupError = !leagueName.trim() || !seasonName.trim() ? 'Add a league and season name.'
    : names.some(name => !name.trim()) ? 'Every player needs a name.'
    : !individual && !team ? 'Enable at least one competition.' : null
  const invalid = Boolean(setupError || nightsError || holesError || teamError || individualError || scrambleError)
  return <main className="setup-page"><header className="setup-header"><Brand /><button className="text-button" onClick={onCancel}>Back home</button></header>
    <form className="setup" onSubmit={event => { event.preventDefault(); if (!invalid) onCreate(createLeague({ leagueName, seasonName, playerNames: names, nights: Number(nights), startDate: startDate || undefined, individual, team, holes: Number(holes), teamSize: teamSizeNumber, direction, manualTeams: manual, individualPoints, teamPoints })) }}>
      <div><p className="kicker">Make it yours</p><h1>Set up the season</h1><p className="muted">Choose your roster and scoring rules before creating the season.</p></div>
      <fieldset><legend>Club details</legend><div className="form-grid"><label>League name<input value={leagueName} onChange={e => setLeagueName(e.target.value)} /></label><label>Season name<input value={seasonName} onChange={e => setSeasonName(e.target.value)} /></label><label>League nights<input type="number" min="1" max={MAX_NIGHTS} aria-invalid={Boolean(nightsError)} aria-describedby={nightsError ? "nights-error" : undefined} value={nights} onChange={e => setNights(e.target.value)} />{nightsError && <span className="field-error" id="nights-error">{nightsError}</span>}</label><label>Start date <small>(optional)</small><input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></label></div></fieldset>
      <fieldset><legend>Players</legend><div className="player-list">{names.map((name, index) => <label key={index}>Player {index + 1}<span><input value={name} onChange={e => setNames(current => current.map((value, i) => i === index ? e.target.value : value))} />{names.length > 2 && <button type="button" className="remove" aria-label={`Remove player ${index + 1}`} onClick={() => setNames(current => current.filter((_, i) => i !== index))}>×</button>}</span></label>)}</div><button type="button" className="text-button" onClick={() => setNames(current => [...current, `Player ${current.length + 1}`])}>+ Add player</button></fieldset>
      <fieldset><legend>Competition</legend><div className="check-row"><label><input type="checkbox" checked={individual} onChange={e => setIndividual(e.target.checked)} /> Individual stroke play</label><label><input type="checkbox" checked={team} onChange={e => setTeam(e.target.checked)} /> Team scramble</label></div><div className="form-grid"><label>Holes per competition<input type="number" min="1" max={MAX_HOLES} aria-invalid={Boolean(holesError)} aria-describedby={holesError ? "holes-error" : undefined} value={holes} onChange={e => setHoles(e.target.value)} />{holesError && <span className="field-error" id="holes-error">{holesError}</span>}</label>{team && <label>Players per team<input type="number" min="2" max={Math.floor(names.length / 2)} aria-invalid={Boolean(teamError)} aria-describedby={teamError ? "team-error" : undefined} value={teamSize} onChange={e => setTeamSize(e.target.value)} />{teamError && <span className="field-error" id="team-error">{teamError}</span>}</label>}<label>Championship winner<select value={direction} onChange={e => setDirection(e.target.value as 'lowest' | 'highest')}><option value="lowest">Lowest points</option><option value="highest">Highest points</option></select></label>{team && <label>Team assignments<select value={manual ? 'manual' : 'automatic'} onChange={e => setManual(e.target.value === 'manual')}><option value="automatic">Automatic rotation</option><option value="manual">Manual edits</option></select></label>}</div></fieldset>
      <fieldset>
        <legend>Placement points</legend>
        <p className="muted small">{title(direction)} championship points win. Ties award the average of the points for the places tied.</p>
        {individual && <PlacementInputs kind="individual" values={individualDraft} error={individualError}
          onChange={(index, value) => setIndividualOverrides(current => ({ ...current, [index]: value }))} />}
        {teamCount > 0 && <PlacementInputs kind="team" values={teamDraft} error={scrambleError}
          onChange={(index, value) => setTeamOverrides(current => ({ ...current, [index]: value }))} />}
      </fieldset>
      {setupError && <p className="form-error" role="alert">{setupError}</p>}<div className="form-actions"><button type="button" className="button quiet" onClick={onCancel}>Cancel</button><button className="button gold" disabled={invalid}>Create league</button></div>
    </form></main>
}

const ordinal = new Intl.PluralRules('en', { type: 'ordinal' })
const ordinalSuffix = { one: 'st', two: 'nd', few: 'rd', other: 'th', many: 'th', zero: 'th' }

function PlacementInputs({ kind, values, error, onChange }: {
  kind: 'individual' | 'team'; values: string[]; error: string | null
  onChange: (index: number, value: string) => void
}) {
  const team = kind === 'team'
  return <div className="placement-group">
    <h3>{team ? 'Team scramble' : 'Individual stroke play'}</h3>
    {team && <p className="muted small">Each team member receives the full placement point value.</p>}
    <div className="form-grid">{values.map((value, index) => {
      const place = index + 1
      return <label key={index}>
        {place}{ordinalSuffix[ordinal.select(place)]} place{team ? ' team' : ''}
        <input type="number" min="0" step="any" inputMode="decimal" required value={value}
          aria-invalid={!validPoint(parsePoint(value))}
          aria-describedby={error ? `${kind}-points-error` : undefined}
          onChange={event => onChange(index, event.target.value)} />
      </label>
    })}</div>
    {error && <p className="form-error" id={`${kind}-points-error`}>{error}</p>}
  </div>
}

function LeagueShell({ league, isDemo, view, onView, onSave, onHome, onResetDemo, onNewLeague }: { league: League; isDemo: boolean; view: View; onView: (view: View) => void; onSave: (league: League) => void; onHome: () => void; onResetDemo: () => void; onNewLeague: () => void }) {
  const season = league.season; const standings = calculateStandings(season.players, season.nights, season.config)
  function saveCourse(nightId: string, course: string) {
    onSave(updateNightCourse(league, nightId, course))
  }
  const actions = <>
    <div className="storage-note"><b>Saved in this browser</b><span>League data is local and does not sync across devices.</span></div>
    <div className="sidebar-actions">
      {isDemo ? <button className="text-button light" onClick={onResetDemo}>Reset demo</button>
        : <button className="text-button light" onClick={onNewLeague}>Replace league</button>}
      <button className="text-button light" onClick={onHome}>Exit league</button>
    </div>
  </>
  return <div className="app-shell"><aside className="sidebar"><button className="brand-button" onClick={onHome}><Brand /></button><div className="league-identity"><small>{isDemo ? 'DEMO LEAGUE' : 'MY LEAGUE'}</small><strong>{league.name}</strong><span>{season.name}</span></div>
    <nav>{(['clubhouse', 'standings', 'scorecard', 'schedule'] as View[]).map(item => <button key={item} className={view === item ? 'active' : ''} onClick={() => onView(item)}>{navIcon(item)}<span>{title(item)}</span></button>)}</nav>
    {actions}
  </aside><main className="app-main"><header className="mobile-header"><Brand compact /><strong>{league.name}</strong></header>
    <div className="mobile-league-actions">{actions}</div>
    {view === 'clubhouse' && <Clubhouse onCourse={saveCourse} league={league} standings={standings} onScore={() => onView('scorecard')} />}
    {view === 'standings' && <Standings league={league} standings={standings} />}
    {view === 'scorecard' && <Scorecard onCourse={saveCourse} league={league} onSave={onSave} />}
    {view === 'schedule' && <Schedule onCourse={saveCourse} league={league} onSave={onSave} />}
    <nav className="mobile-nav">{(['clubhouse', 'standings', 'scorecard', 'schedule'] as View[]).map(item => <button key={item} className={view === item ? 'active' : ''} onClick={() => onView(item)}>{navIcon(item)}<small>{title(item)}</small></button>)}</nav>
  </main></div>
}

function CourseEditor({ course, onSave }: { course?: string; onSave: (course: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  if (!editing) return <button type="button" className="text-button" onClick={() => {
    setDraft(course ?? '')
    setEditing(true)
  }}>{course ? 'Edit course name' : 'Add course name'}</button>

  return <form className="course-editor" onSubmit={event => {
    event.preventDefault()
    onSave(draft)
    setEditing(false)
  }}>
    <label>Course name <input value={draft} onChange={event => setDraft(event.target.value)} /></label>
    <div>
      <button className="button gold small-button">Save course</button>
      <button type="button" className="button quiet small-button" onClick={() => setEditing(false)}>Cancel</button>
    </div>
  </form>
}

function navIcon(item: View) { return <span aria-hidden="true">{{ clubhouse: '⌂', standings: '≡', scorecard: '✎', schedule: '□' }[item]}</span> }
function title(value: string) { return value[0].toUpperCase() + value.slice(1) }
function formatDate(value?: string) { if (!value) return 'Date TBD'; return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T12:00:00`)) }
function playerName(league: League, id: string) { return league.season.players.find(player => player.id === id)?.name ?? 'Unknown' }
function teamName(league: League, team: TeamAssignment) { return team.playerIds.map(id => playerName(league, id).split(' ')[0]).join(' + ') }

function Clubhouse({ onCourse, league, standings, onScore }: { onCourse: (id: string, course: string) => void; league: League; standings: ReturnType<typeof calculateStandings>; onScore: () => void }) {
  const { season } = league; const complete = season.nights.filter(night => isNightComplete(night, season.players, season.config)); const next = season.nights.find(night => !isNightComplete(night, season.players, season.config)); const leaders = standings.filter(item => item.position === 1)
  return <div className="page"><PageHead kicker="Welcome to the clubhouse" title={league.name} note={season.name} /><div className="progress"><div><span>{complete.length} of {season.nights.length} league nights complete</span><b>{Math.round(complete.length / season.nights.length * 100)}%</b></div><progress value={complete.length} max={season.nights.length} /></div>
    <section className="dashboard-grid"><article className="panel leader-panel"><p className="panel-label">CHAMPIONSHIP {leaders.length > 1 ? 'CO-LEADERS' : 'LEADER'}</p><h2>{leaders.map(item => playerName(league, item.playerId)).join(' & ') || 'The season starts here'}</h2>{complete.length > 0 ? <p><strong>{leaders[0]?.totalPoints} pts</strong> · {season.config.direction === 'lowest' ? 'Low score leads' : 'High score leads'}</p> : <p>Enter the first scores to establish a leader.</p>}<div className="trophy">♜</div></article>
      <article className="panel next-panel"><p className="panel-label">NEXT LEAGUE NIGHT</p>{next ? <><div className="night-number">{String(next.number).padStart(2, '0')}</div><h2>{next.course || 'Course TBD'}</h2><p>{formatDate(next.date)} · {season.config.competitions.individual.enabled && `${season.config.competitions.individual.holes}-hole stroke play`}{season.config.competitions.individual.enabled && season.config.competitions.team.enabled && ' + '}{season.config.competitions.team.enabled && `${season.config.competitions.team.holes}-hole scramble`}</p>{next.teams.length > 0 && <div className="team-chips">{next.teams.map(team => <span key={team.id}>{teamName(league, team)}</span>)}</div>}<div className="next-actions"><button className="button gold" onClick={onScore}>Enter scores</button><CourseEditor key={next.id} course={next.course} onSave={course => onCourse(next.id, course)} /></div></> : <><h2>Season complete</h2><p>Every league night is in the books.</p></>}</article>
      <article className="panel recent-panel"><p className="panel-label">RECENT RESULTS</p>{complete.length ? complete.slice(-3).reverse().map(night => <div className="result-row" key={night.id}><span><b>Night {night.number}</b><small>{night.course || 'Course TBD'}</small></span><strong>Final</strong></div>) : <p className="empty">No final results yet. Glory awaits.</p>}</article></section>
  </div>
}

function PageHead({ kicker, title, note }: { kicker: string; title: string; note: string }) { return <header className="page-head"><div><p className="kicker">{kicker}</p><h1>{title}</h1><p>{note}</p></div></header> }

function Standings({ league, standings }: { league: League; standings: ReturnType<typeof calculateStandings> }) {
  const { season } = league; const anyComplete = season.nights.some(night => isNightComplete(night, season.players, season.config))
  return <div className="page"><PageHead kicker="Race for the jacket" title="Championship standings" note={`${season.config.direction === 'lowest' ? 'Lowest' : 'Highest'} cumulative point total wins. Ties share position.`} />
    <div className="table-card"><div className="table-scroll"><table><thead><tr><th>Pos</th><th>Player</th><th>Individual</th><th>Team</th><th>Total</th><th>Behind</th><th>Nights</th></tr></thead><tbody>{standings.map(item => <tr key={item.playerId}><td className="position">{anyComplete ? item.position : '–'}</td><td><b>{playerName(league, item.playerId)}</b></td><td>{formatPoints(item.individualPoints)}</td><td>{formatPoints(item.teamPoints)}</td><td><strong>{formatPoints(item.totalPoints)}</strong></td><td>{anyComplete ? item.behind === 0 ? '—' : formatPoints(item.behind) : '—'}</td><td>{item.nightsCompleted}</td></tr>)}</tbody></table></div><footer>Split points are used for tied weekly scores. Only finalized league nights count.</footer></div>
  </div>
}
function formatPoints(value: number) { return Number.isInteger(value) ? String(value) : value.toFixed(1) }

function Scorecard({ onCourse, league, onSave }: { onCourse: (id: string, course: string) => void; league: League; onSave: (league: League) => void }) {
  const { season } = league; const [selectedId, setSelectedId] = useState(season.nights.find(night => !isNightComplete(night, season.players, season.config))?.id ?? season.nights[0].id)
  const night = season.nights.find(item => item.id === selectedId)!; const [individual, setIndividual] = useState<Record<string, string>>({}); const [teams, setTeams] = useState<Record<string, string>>({}); const [message, setMessage] = useState('')
  useEffect(() => { setIndividual(Object.fromEntries(season.players.map(player => [player.id, String(night.result?.individualScores?.[player.id] ?? '')]))); setTeams(Object.fromEntries(night.teams.map(team => [team.id, String(night.result?.teamScores?.[team.id] ?? '')]))); setMessage('') }, [selectedId, night.id])
  const parsedIndividual = Object.fromEntries(Object.entries(individual).filter(([, value]) => value !== '').map(([key, value]) => [key, Number(value)])); const parsedTeams = Object.fromEntries(Object.entries(teams).filter(([, value]) => value !== '').map(([key, value]) => [key, Number(value)]))
  const draft: LeagueNight = { ...night, result: { source: 'manual', individualScores: parsedIndividual, teamScores: parsedTeams } }
  const complete = hasValidScores(draft, season.players, season.config)
  const preview = complete ? previewNight(draft, season.config) : null
  function finalize() { if (!complete) return; const next = structuredClone(league); const target = next.season.nights.find(item => item.id === selectedId)!; target.result = { ...draft.result!, finalizedAt: new Date().toISOString() }; onSave(next); setMessage('Scores saved. Standings recalculated.') }
  return <div className="page"><PageHead kicker="Post a round" title="League night scorecard" note="Enter total strokes. Lower strokes always place better." />
    <div className="score-layout"><section className="panel score-form"><label className="select-night">League night<select value={selectedId} onChange={e => setSelectedId(e.target.value)}>{season.nights.map(item => <option key={item.id} value={item.id}>Night {item.number} · {item.course || 'Course TBD'}{isNightComplete(item, season.players, season.config) ? ' · Final' : ''}</option>)}</select></label><div className="score-heading"><div><p className="panel-label">NIGHT {night.number}</p><h2>{night.course || 'Course TBD'}</h2><span>{formatDate(night.date)}</span></div>{night.result?.finalizedAt && <span className="final-badge">FINAL · EDITING</span>}</div>
      <CourseEditor key={night.id} course={night.course} onSave={course => onCourse(night.id, course)} />
      {season.config.competitions.individual.enabled && <ScoreGroup title={`${season.config.competitions.individual.holes}-hole individual`} rows={season.players.map(player => ({ id: player.id, label: player.name }))} values={individual} onChange={setIndividual} awards={preview?.individual} />}
      {season.config.competitions.team.enabled && <ScoreGroup title={`${season.config.competitions.team.holes}-hole scramble`} rows={night.teams.map(team => ({ id: team.id, label: teamName(league, team) }))} values={teams} onChange={setTeams} awards={preview?.teams} />}
      {!complete && <p className="form-error">Enter a positive whole number of strokes for each score before finalizing.</p>}{message && <p className="success" role="status">{message}</p>}<button className="button gold full" disabled={!complete} onClick={finalize}>{night.result?.finalizedAt ? 'Save corrected results' : 'Finalize league night'}</button></section>
      <aside className="panel scoring-note"><p className="panel-label">HOW POINTS WORK</p><h3>Placement, kept simple.</h3><p>Individual points: {season.config.competitions.individual.points.join(' · ')}</p>{season.config.competitions.team.enabled && <p>Team points: {season.config.competitions.team.points.join(' · ')} per player</p>}<p>Tied scores split the points for the places they occupy.</p><small>Incomplete drafts never affect official standings.</small></aside></div>
  </div>
}

function ScoreGroup({ title, rows, values, onChange, awards }: { title: string; rows: { id: string; label: string }[]; values: Record<string, string>; onChange: (values: Record<string, string>) => void; awards?: Record<string, number> }) {
  return <div className="score-group"><h3>{title}</h3>{rows.map(row => <label key={row.id}><span>{row.label}</span><span className="score-input"><input aria-label={`${row.label} strokes`} type="number" min="1" inputMode="numeric" value={values[row.id] ?? ''} onChange={e => onChange({ ...values, [row.id]: e.target.value })} /><small>strokes</small></span><b>{awards?.[row.id] != null ? `${formatPoints(awards[row.id])} pts` : '—'}</b></label>)}</div>
}

function Schedule({ onCourse, league, onSave }: { onCourse: (id: string, course: string) => void; league: League; onSave: (league: League) => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  return <div className="page"><PageHead kicker="The season at a glance" title="Schedule" note={`${league.season.nights.length} league nights · Dates, courses, formats and pairings`} /><div className="schedule-list">{league.season.nights.map(night => <ScheduleNight key={night.id} league={league} night={night} onCourse={course => onCourse(night.id, course)} editing={editing === night.id} onEdit={() => setEditing(night.id)} onCancel={() => setEditing(null)} onSave={updated => { const next = structuredClone(league); next.season.nights = next.season.nights.map(item => item.id === updated.id ? updated : item); onSave(next); setEditing(null) }} />)}</div></div>
}

function ScheduleNight({ league, night, editing, onEdit, onCancel, onSave, onCourse }: { onCourse: (course: string) => void; league: League; night: LeagueNight; editing: boolean; onEdit: () => void; onCancel: () => void; onSave: (night: LeagueNight) => void }) {
  const finalized = isNightComplete(night, league.season.players, league.season.config); const [date, setDate] = useState(night.date ?? ''); const [course, setCourse] = useState(night.course ?? ''); const [teams, setTeams] = useState(night.teams)
  const locked = Boolean(night.result?.finalizedAt)
  const teamSize = league.season.config.competitions.team.teamSize ?? 2; const assignmentError = league.season.config.competitions.team.enabled ? validateAssignments(teams, league.season.players, teamSize) : null
  function changePlayer(teamIndex: number, playerIndex: number, playerId: string) { setTeams(current => current.map((team, ti) => ti === teamIndex ? { ...team, playerIds: team.playerIds.map((id, pi) => pi === playerIndex ? playerId : id) } : team)) }
  return <article className={`schedule-card ${finalized ? 'complete' : ''}`}><div className="week"><small>NIGHT</small><strong>{String(night.number).padStart(2, '0')}</strong></div><div className="schedule-body">{editing ? <div className="schedule-edit"><div className="form-grid"><label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label>Course<input value={course} placeholder="Course name" onChange={e => setCourse(e.target.value)} /></label></div>{teams.map((team, teamIndex) => <div className="team-edit" key={team.id}><b>Team {teamIndex + 1}</b>{team.playerIds.map((id, playerIndex) => <select key={playerIndex} value={id} onChange={e => changePlayer(teamIndex, playerIndex, e.target.value)}>{league.season.players.map(player => <option value={player.id} key={player.id}>{player.name}</option>)}</select>)}</div>)}{assignmentError && <p className="form-error">{assignmentError}</p>}<div><button className="button quiet small-button" onClick={onCancel}>Cancel</button><button className="button gold small-button" disabled={Boolean(assignmentError)} onClick={() => onSave({ ...night, date: date || undefined, course: course.trim() || undefined, teams })}>Save changes</button></div></div> : <><div className="schedule-title"><div><h2>{night.course || 'Course TBD'}</h2><p>{formatDate(night.date)}</p></div><span className={finalized ? 'status final' : 'status'}>{finalized ? 'Complete' : locked ? 'Needs correction' : 'Upcoming'}</span></div><p className="formats">{league.season.config.competitions.individual.enabled && `${league.season.config.competitions.individual.holes}-hole stroke play`}{league.season.config.competitions.individual.enabled && league.season.config.competitions.team.enabled && ' · '}{league.season.config.competitions.team.enabled && `${league.season.config.competitions.team.holes}-hole scramble`}</p>{night.teams.length > 0 && <div className="team-chips">{night.teams.map(team => <span key={team.id}>{teamName(league, team)}</span>)}</div>}{finalized && <div className="round-summary">{night.result?.individualScores && <span>Individual: {league.season.players.map(player => `${player.name.split(' ')[0]} ${night.result!.individualScores![player.id]}`).join(' · ')}</span>}{night.result?.teamScores && <span>Scramble: {night.teams.map(team => `${teamName(league, team)} ${night.result!.teamScores![team.id]}`).join(' · ')}</span>}</div>}{!locked && <button className="text-button" onClick={() => { setDate(night.date ?? ''); setCourse(night.course ?? ''); setTeams(night.teams); onEdit() }}>Edit date, course & teams</button>}{locked && <div><CourseEditor course={night.course} onSave={onCourse} /><div><small>Historical assignments are locked. Correct scores from Scorecard.</small></div></div>}</>}</div></article>
}
