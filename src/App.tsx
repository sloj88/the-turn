import { useEffect, useState } from 'react'
import { Brand } from './components/Brand'
import { calculateStandings, isNightComplete, previewNight } from './domain/scoring'
import { generateTeams, validateAssignments, validateTeamConfiguration } from './domain/rotation'
import type { League, LeagueNight, TeamAssignment } from './domain/types'
import { createDemoLeague, createLeague, defaultPoints } from './data'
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
  if (mode === 'create') return <CreateLeague onCancel={() => setMode('landing')} onCreate={created => { leagueStore.saveUser(created); setLeague(created); setIsDemo(false); setMode('league') }} />
  if (!league) return null
  return <LeagueShell league={league} isDemo={isDemo} view={view} onView={setView} onSave={save} onHome={home} onResetDemo={() => openDemo(true)} onNewLeague={() => setMode('create')} />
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
  const [nights, setNights] = useState(9); const [startDate, setStartDate] = useState('')
  const [individual, setIndividual] = useState(true); const [team, setTeam] = useState(true)
  const [holes, setHoles] = useState(9); const [teamSize, setTeamSize] = useState(2)
  const [direction, setDirection] = useState<'lowest' | 'highest'>('lowest'); const [manual, setManual] = useState(false)
  const individualDefaults = defaultPoints(names.length, 'individual', direction)
  const teamCount = names.length % teamSize === 0 ? names.length / teamSize : 0
  const teamDefaults = defaultPoints(teamCount, 'team', direction)
  const [individualPointsText, setIndividualPointsText] = useState('1, 2, 3, 4')
  const [teamPointsText, setTeamPointsText] = useState('1, 3')
  useEffect(() => setIndividualPointsText(individualDefaults.join(', ')), [names.length, direction])
  useEffect(() => setTeamPointsText(teamDefaults.join(', ')), [teamCount, direction])
  const individualPoints = parsePoints(individualPointsText); const teamPoints = parsePoints(teamPointsText)
  const teamError = team ? validateTeamConfiguration(names.length, teamSize) : null
  const pointsAligned = (points: number[]) => points.every((point, index) => index === 0 || (direction === 'lowest' ? point >= points[index - 1] : point <= points[index - 1]))
  const error = !leagueName.trim() || !seasonName.trim() ? 'Add a league and season name.' : names.some(name => !name.trim()) ? 'Every player needs a name.' : !individual && !team ? 'Enable at least one competition.' : teamError ?? (individual && individualPoints.length !== names.length ? `Add ${names.length} individual point values.` : null) ?? (team && teamPoints.length !== teamCount ? `Add ${teamCount} team point values.` : null) ?? (individual && !pointsAligned(individualPoints) ? `For a ${direction}-points championship, better finishes must award ${direction === 'lowest' ? 'fewer' : 'more'} points.` : null) ?? (team && !pointsAligned(teamPoints) ? `Team points must follow the ${direction}-points championship direction.` : null)
  return <main className="setup-page"><header className="setup-header"><Brand /><button className="text-button" onClick={onCancel}>Back home</button></header>
    <form className="setup" onSubmit={event => { event.preventDefault(); if (!error) onCreate(createLeague({ leagueName, seasonName, playerNames: names, nights, startDate: startDate || undefined, individual, team, holes, teamSize, direction, manualTeams: manual, individualPoints, teamPoints })) }}>
      <div><p className="kicker">Make it yours</p><h1>Set up the season</h1><p className="muted">Sensible defaults now, easy edits before the first finalized round.</p></div>
      <fieldset><legend>Club details</legend><div className="form-grid"><label>League name<input value={leagueName} onChange={e => setLeagueName(e.target.value)} /></label><label>Season name<input value={seasonName} onChange={e => setSeasonName(e.target.value)} /></label><label>League nights<input type="number" min="1" max="52" value={nights} onChange={e => setNights(Number(e.target.value))} /></label><label>Start date <small>(optional)</small><input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></label></div></fieldset>
      <fieldset><legend>Players</legend><div className="player-list">{names.map((name, index) => <label key={index}>Player {index + 1}<span><input value={name} onChange={e => setNames(current => current.map((value, i) => i === index ? e.target.value : value))} />{names.length > 2 && <button type="button" className="remove" aria-label={`Remove player ${index + 1}`} onClick={() => setNames(current => current.filter((_, i) => i !== index))}>×</button>}</span></label>)}</div><button type="button" className="text-button" onClick={() => setNames(current => [...current, `Player ${current.length + 1}`])}>+ Add player</button></fieldset>
      <fieldset><legend>Competition</legend><div className="check-row"><label><input type="checkbox" checked={individual} onChange={e => setIndividual(e.target.checked)} /> Individual stroke play</label><label><input type="checkbox" checked={team} onChange={e => setTeam(e.target.checked)} /> Team scramble</label></div><div className="form-grid"><label>Holes per competition<input type="number" min="1" max="36" value={holes} onChange={e => setHoles(Number(e.target.value))} /></label>{team && <label>Players per team<input type="number" min="2" value={teamSize} onChange={e => setTeamSize(Number(e.target.value))} /></label>}<label>Championship winner<select value={direction} onChange={e => setDirection(e.target.value as 'lowest' | 'highest')}><option value="lowest">Lowest points</option><option value="highest">Highest points</option></select></label>{team && <label>Team assignments<select value={manual ? 'manual' : 'automatic'} onChange={e => setManual(e.target.value === 'manual')}><option value="automatic">Automatic rotation</option><option value="manual">Manual edits</option></select></label>}</div></fieldset>
      <fieldset><legend>Placement points</legend><p className="muted small">Comma-separated points for each finishing position. Ties split occupied-position points.</p><div className="form-grid">{individual && <label>Individual: 1st through {names.length}<input value={individualPointsText} onChange={e => setIndividualPointsText(e.target.value)} /></label>}{team && <label>Teams: 1st through {teamCount || '—'}<input value={teamPointsText} onChange={e => setTeamPointsText(e.target.value)} /></label>}</div></fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}<div className="form-actions"><button type="button" className="button quiet" onClick={onCancel}>Cancel</button><button className="button gold" disabled={Boolean(error)}>Create league</button></div>
    </form></main>
}

function parsePoints(value: string) { return value.split(',').map(Number).filter(number => Number.isFinite(number) && number >= 0) }

function LeagueShell({ league, isDemo, view, onView, onSave, onHome, onResetDemo, onNewLeague }: { league: League; isDemo: boolean; view: View; onView: (view: View) => void; onSave: (league: League) => void; onHome: () => void; onResetDemo: () => void; onNewLeague: () => void }) {
  const season = league.season; const standings = calculateStandings(season.players, season.nights, season.config)
  return <div className="app-shell"><aside className="sidebar"><button className="brand-button" onClick={onHome}><Brand /></button><div className="league-identity"><small>{isDemo ? 'DEMO LEAGUE' : 'MY LEAGUE'}</small><strong>{league.name}</strong><span>{season.name}</span></div>
    <nav>{(['clubhouse', 'standings', 'scorecard', 'schedule'] as View[]).map(item => <button key={item} className={view === item ? 'active' : ''} onClick={() => onView(item)}>{navIcon(item)}<span>{title(item)}</span></button>)}</nav>
    <div className="storage-note"><b>Saved on this device</b><span>No account needed. v0.1 data is not synced across devices.</span></div>
    <div className="sidebar-actions">{isDemo ? <button className="text-button light" onClick={onResetDemo}>Reset demo</button> : <button className="text-button light" onClick={onNewLeague}>Replace league</button>}<button className="text-button light" onClick={onHome}>Exit league</button></div>
  </aside><main className="app-main"><header className="mobile-header"><Brand compact /><strong>{league.name}</strong></header>
    {view === 'clubhouse' && <Clubhouse league={league} standings={standings} onScore={() => onView('scorecard')} />}
    {view === 'standings' && <Standings league={league} standings={standings} />}
    {view === 'scorecard' && <Scorecard league={league} onSave={onSave} />}
    {view === 'schedule' && <Schedule league={league} onSave={onSave} />}
    <nav className="mobile-nav">{(['clubhouse', 'standings', 'scorecard', 'schedule'] as View[]).map(item => <button key={item} className={view === item ? 'active' : ''} onClick={() => onView(item)}>{navIcon(item)}<small>{title(item)}</small></button>)}</nav>
  </main></div>
}

function navIcon(item: View) { return <span aria-hidden="true">{{ clubhouse: '⌂', standings: '≡', scorecard: '✎', schedule: '□' }[item]}</span> }
function title(value: string) { return value[0].toUpperCase() + value.slice(1) }
function formatDate(value?: string) { if (!value) return 'Date TBD'; return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T12:00:00`)) }
function playerName(league: League, id: string) { return league.season.players.find(player => player.id === id)?.name ?? 'Unknown' }
function teamName(league: League, team: TeamAssignment) { return team.playerIds.map(id => playerName(league, id).split(' ')[0]).join(' + ') }

function Clubhouse({ league, standings, onScore }: { league: League; standings: ReturnType<typeof calculateStandings>; onScore: () => void }) {
  const { season } = league; const complete = season.nights.filter(night => isNightComplete(night, season.players, season.config)); const next = season.nights.find(night => !isNightComplete(night, season.players, season.config)); const leaders = standings.filter(item => item.position === 1)
  return <div className="page"><PageHead kicker="Welcome to the clubhouse" title={league.name} note={season.name} /><div className="progress"><div><span>{complete.length} of {season.nights.length} league nights complete</span><b>{Math.round(complete.length / season.nights.length * 100)}%</b></div><progress value={complete.length} max={season.nights.length} /></div>
    <section className="dashboard-grid"><article className="panel leader-panel"><p className="panel-label">CHAMPIONSHIP {leaders.length > 1 ? 'CO-LEADERS' : 'LEADER'}</p><h2>{leaders.map(item => playerName(league, item.playerId)).join(' & ') || 'The season starts here'}</h2>{complete.length > 0 ? <p><strong>{leaders[0]?.totalPoints} pts</strong> · {season.config.direction === 'lowest' ? 'Low score leads' : 'High score leads'}</p> : <p>Enter the first scores to establish a leader.</p>}<div className="trophy">♜</div></article>
      <article className="panel next-panel"><p className="panel-label">NEXT LEAGUE NIGHT</p>{next ? <><div className="night-number">{String(next.number).padStart(2, '0')}</div><h2>{next.course || 'Course TBD'}</h2><p>{formatDate(next.date)} · {season.config.competitions.individual.enabled && `${season.config.competitions.individual.holes}-hole stroke play`}{season.config.competitions.individual.enabled && season.config.competitions.team.enabled && ' + '}{season.config.competitions.team.enabled && `${season.config.competitions.team.holes}-hole scramble`}</p>{next.teams.length > 0 && <div className="team-chips">{next.teams.map(team => <span key={team.id}>{teamName(league, team)}</span>)}</div>}<button className="button gold" onClick={onScore}>Enter scores</button></> : <><h2>Season complete</h2><p>Every league night is in the books.</p></>}</article>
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

function Scorecard({ league, onSave }: { league: League; onSave: (league: League) => void }) {
  const { season } = league; const [selectedId, setSelectedId] = useState(season.nights.find(night => !isNightComplete(night, season.players, season.config))?.id ?? season.nights[0].id)
  const night = season.nights.find(item => item.id === selectedId)!; const [individual, setIndividual] = useState<Record<string, string>>({}); const [teams, setTeams] = useState<Record<string, string>>({}); const [message, setMessage] = useState('')
  useEffect(() => { setIndividual(Object.fromEntries(season.players.map(player => [player.id, String(night.result?.individualScores?.[player.id] ?? '')]))); setTeams(Object.fromEntries(night.teams.map(team => [team.id, String(night.result?.teamScores?.[team.id] ?? '')]))); setMessage('') }, [selectedId, night.id])
  const parsedIndividual = Object.fromEntries(Object.entries(individual).filter(([, value]) => value !== '').map(([key, value]) => [key, Number(value)])); const parsedTeams = Object.fromEntries(Object.entries(teams).filter(([, value]) => value !== '').map(([key, value]) => [key, Number(value)]))
  const complete = (!season.config.competitions.individual.enabled || season.players.every(player => parsedIndividual[player.id] > 0)) && (!season.config.competitions.team.enabled || night.teams.every(team => parsedTeams[team.id] > 0))
  const draft: LeagueNight = { ...night, result: { source: 'manual', individualScores: parsedIndividual, teamScores: parsedTeams } }; const preview = complete ? previewNight(draft, season.config) : null
  function finalize() { if (!complete) return; const next = structuredClone(league); const target = next.season.nights.find(item => item.id === selectedId)!; target.result = { ...draft.result!, finalizedAt: new Date().toISOString() }; onSave(next); setMessage('Scores saved. Standings recalculated.') }
  return <div className="page"><PageHead kicker="Post a round" title="League night scorecard" note="Enter total strokes. Lower strokes always place better." />
    <div className="score-layout"><section className="panel score-form"><label className="select-night">League night<select value={selectedId} onChange={e => setSelectedId(e.target.value)}>{season.nights.map(item => <option key={item.id} value={item.id}>Night {item.number} · {item.course || 'Course TBD'}{isNightComplete(item, season.players, season.config) ? ' · Final' : ''}</option>)}</select></label><div className="score-heading"><div><p className="panel-label">NIGHT {night.number}</p><h2>{night.course || 'Course TBD'}</h2><span>{formatDate(night.date)}</span></div>{isNightComplete(night, season.players, season.config) && <span className="final-badge">FINAL · EDITING</span>}</div>
      {season.config.competitions.individual.enabled && <ScoreGroup title={`${season.config.competitions.individual.holes}-hole individual`} rows={season.players.map(player => ({ id: player.id, label: player.name }))} values={individual} onChange={setIndividual} awards={preview?.individual} />}
      {season.config.competitions.team.enabled && <ScoreGroup title={`${season.config.competitions.team.holes}-hole scramble`} rows={night.teams.map(team => ({ id: team.id, label: teamName(league, team) }))} values={teams} onChange={setTeams} awards={preview?.teams} />}
      {!complete && <p className="form-error">Enter a positive stroke total for every {season.config.competitions.team.enabled ? 'player and team' : 'player'} before finalizing.</p>}{message && <p className="success" role="status">{message}</p>}<button className="button gold full" disabled={!complete} onClick={finalize}>{isNightComplete(night, season.players, season.config) ? 'Save corrected results' : 'Finalize league night'}</button></section>
      <aside className="panel scoring-note"><p className="panel-label">HOW POINTS WORK</p><h3>Placement, kept simple.</h3><p>Individual points: {season.config.competitions.individual.points.join(' · ')}</p>{season.config.competitions.team.enabled && <p>Team points: {season.config.competitions.team.points.join(' · ')} per player</p>}<p>Tied scores split the points for the places they occupy.</p><small>Incomplete drafts never affect official standings.</small></aside></div>
  </div>
}

function ScoreGroup({ title, rows, values, onChange, awards }: { title: string; rows: { id: string; label: string }[]; values: Record<string, string>; onChange: (values: Record<string, string>) => void; awards?: Record<string, number> }) {
  return <div className="score-group"><h3>{title}</h3>{rows.map(row => <label key={row.id}><span>{row.label}</span><span className="score-input"><input aria-label={`${row.label} strokes`} type="number" min="1" inputMode="numeric" value={values[row.id] ?? ''} onChange={e => onChange({ ...values, [row.id]: e.target.value })} /><small>strokes</small></span><b>{awards?.[row.id] != null ? `${formatPoints(awards[row.id])} pts` : '—'}</b></label>)}</div>
}

function Schedule({ league, onSave }: { league: League; onSave: (league: League) => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  return <div className="page"><PageHead kicker="The season at a glance" title="Schedule" note={`${league.season.nights.length} league nights · Dates, courses, formats and pairings`} /><div className="schedule-list">{league.season.nights.map(night => <ScheduleNight key={night.id} league={league} night={night} editing={editing === night.id} onEdit={() => setEditing(night.id)} onCancel={() => setEditing(null)} onSave={updated => { const next = structuredClone(league); next.season.nights = next.season.nights.map(item => item.id === updated.id ? updated : item); onSave(next); setEditing(null) }} />)}</div></div>
}

function ScheduleNight({ league, night, editing, onEdit, onCancel, onSave }: { league: League; night: LeagueNight; editing: boolean; onEdit: () => void; onCancel: () => void; onSave: (night: LeagueNight) => void }) {
  const finalized = isNightComplete(night, league.season.players, league.season.config); const [date, setDate] = useState(night.date ?? ''); const [course, setCourse] = useState(night.course ?? ''); const [teams, setTeams] = useState(night.teams)
  const teamSize = league.season.config.competitions.team.teamSize ?? 2; const assignmentError = league.season.config.competitions.team.enabled ? validateAssignments(teams, league.season.players, teamSize) : null
  function changePlayer(teamIndex: number, playerIndex: number, playerId: string) { setTeams(current => current.map((team, ti) => ti === teamIndex ? { ...team, playerIds: team.playerIds.map((id, pi) => pi === playerIndex ? playerId : id) } : team)) }
  return <article className={`schedule-card ${finalized ? 'complete' : ''}`}><div className="week"><small>NIGHT</small><strong>{String(night.number).padStart(2, '0')}</strong></div><div className="schedule-body">{editing ? <div className="schedule-edit"><div className="form-grid"><label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label>Course<input value={course} placeholder="Course name" onChange={e => setCourse(e.target.value)} /></label></div>{teams.map((team, teamIndex) => <div className="team-edit" key={team.id}><b>Team {teamIndex + 1}</b>{team.playerIds.map((id, playerIndex) => <select key={playerIndex} value={id} onChange={e => changePlayer(teamIndex, playerIndex, e.target.value)}>{league.season.players.map(player => <option value={player.id} key={player.id}>{player.name}</option>)}</select>)}</div>)}{assignmentError && <p className="form-error">{assignmentError}</p>}<div><button className="button quiet small-button" onClick={onCancel}>Cancel</button><button className="button gold small-button" disabled={Boolean(assignmentError)} onClick={() => onSave({ ...night, date: date || undefined, course: course.trim() || undefined, teams })}>Save changes</button></div></div> : <><div className="schedule-title"><div><h2>{night.course || 'Course TBD'}</h2><p>{formatDate(night.date)}</p></div><span className={finalized ? 'status final' : 'status'}>{finalized ? 'Complete' : 'Upcoming'}</span></div><p className="formats">{league.season.config.competitions.individual.enabled && `${league.season.config.competitions.individual.holes}-hole stroke play`}{league.season.config.competitions.individual.enabled && league.season.config.competitions.team.enabled && ' · '}{league.season.config.competitions.team.enabled && `${league.season.config.competitions.team.holes}-hole scramble`}</p>{night.teams.length > 0 && <div className="team-chips">{night.teams.map(team => <span key={team.id}>{teamName(league, team)}</span>)}</div>}{finalized && <div className="round-summary">{night.result?.individualScores && <span>Individual: {league.season.players.map(player => `${player.name.split(' ')[0]} ${night.result!.individualScores![player.id]}`).join(' · ')}</span>}{night.result?.teamScores && <span>Scramble: {night.teams.map(team => `${teamName(league, team)} ${night.result!.teamScores![team.id]}`).join(' · ')}</span>}</div>}{!finalized && <button className="text-button" onClick={onEdit}>Edit date, course & teams</button>}{finalized && <small>Historical assignments are locked. Correct scores from Scorecard.</small>}</>}</div></article>
}
