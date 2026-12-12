import type { CompetitionKind, League, LeagueNight, Player, SeasonConfig } from './domain/types'
import { generateTeams, validateTeamConfiguration } from './domain/rotation'
import { MAX_HOLES, MAX_NIGHTS, placementError, wholeNumberInRange } from './domain/validation'

export function id(prefix: string) { return `${prefix}-${crypto.randomUUID()}` }

export function defaultPoints(count: number, kind: CompetitionKind, direction: 'lowest' | 'highest') {
  if (kind === 'team' && count === 2 && direction === 'lowest') return [1, 3]
  return Array.from({ length: count }, (_, index) => direction === 'lowest' ? index + 1 : count - index)
}

export function createLeague(input: {
  leagueName: string; seasonName: string; playerNames: string[]; nights: number; startDate?: string
  individual: boolean; team: boolean; holes: number; teamSize: number; direction: 'lowest' | 'highest'; manualTeams: boolean
  individualPoints?: number[]; teamPoints?: number[]
}): League {
  if (!wholeNumberInRange(input.nights, 1, MAX_NIGHTS) || !wholeNumberInRange(input.holes, 1, MAX_HOLES)) {
    throw new Error('League nights or holes are outside the supported whole-number range.')
  }
  if (!input.individual && !input.team) throw new Error('Enable at least one competition.')
  const players: Player[] = input.playerNames.map((name, index) => ({ id: `player-${index + 1}`, name: name.trim() }))
  if (input.team) {
    const error = validateTeamConfiguration(players.length, input.teamSize)
    if (error) throw new Error(error)
  }
  const teamCount = input.team ? players.length / input.teamSize : 0
  const config: SeasonConfig = {
    direction: input.direction,
    tiePolicy: 'split',
    assignmentMode: input.manualTeams ? 'manual' : 'automatic',
    competitions: {
      individual: { kind: 'individual', enabled: input.individual, holes: input.holes, points: input.individualPoints ?? defaultPoints(players.length, 'individual', input.direction) },
      team: { kind: 'team', enabled: input.team, holes: input.holes, teamSize: input.teamSize, points: input.teamPoints ?? defaultPoints(teamCount, 'team', input.direction) },
    },
  }
  for (const competition of Object.values(config.competitions)) {
    if (!competition.enabled) continue
    const count = competition.kind === 'individual' ? players.length : teamCount
    const error = placementError(competition.points, count, config.direction)
    if (error) throw new Error(error)
  }
  const nights: LeagueNight[] = Array.from({ length: input.nights }, (_, index) => ({
    id: `night-${index + 1}`,
    number: index + 1,
    date: input.startDate ? addWeeks(input.startDate, index) : undefined,
    teams: input.team ? generateTeams(players, input.teamSize, index + 1) : [],
  }))
  return { id: id('league'), name: input.leagueName.trim(), season: { id: id('season'), name: input.seasonName.trim(), startDate: input.startDate, players, config, nights } }
}

export function updateNightCourse(league: League, nightId: string, course: string): League {
  const nights = league.season.nights.map(night =>
    night.id === nightId ? { ...night, course: course.trim() || undefined } : night)
  return { ...league, season: { ...league.season, nights } }
}

function addWeeks(date: string, weeks: number) {
  const result = new Date(`${date}T12:00:00`)
  result.setDate(result.getDate() + weeks * 7)
  return result.toISOString().slice(0, 10)
}

const demoNames = ['Maya Chen', 'Theo Brooks', 'Nora Flores', 'Cal Mercer']
const courses = ['North Star Golf Club', 'Frostwood Links', 'The Lantern Nine', 'Pine & Iron Club', 'Wintergreen Hollow', 'The Long Thaw', 'Juniper Ridge', 'Cedar Bend', 'Solstice Golf House']

export function createDemoLeague(): League {
  const league = createLeague({ leagueName: 'The Winter League', seasonName: 'Winter 2026–27', playerNames: demoNames, nights: 9, startDate: '2026-12-03', individual: true, team: true, holes: 9, teamSize: 2, direction: 'lowest', manualTeams: false })
  league.id = 'demo-winter-league'
  league.season.id = 'demo-winter-season'
  league.season.nights.forEach((night, index) => { night.course = courses[index] })
  const results = [
    { individuals: [41, 44, 43, 46], teams: [38, 40] },
    { individuals: [45, 42, 42, 47], teams: [39, 41] },
    { individuals: [43, 46, 44, 41], teams: [40, 37] },
  ]
  results.forEach((scores, index) => {
    const night = league.season.nights[index]
    night.result = {
      source: 'manual',
      individualScores: Object.fromEntries(league.season.players.map((player, playerIndex) => [player.id, scores.individuals[playerIndex]])),
      teamScores: Object.fromEntries(night.teams.map((team, teamIndex) => [team.id, scores.teams[teamIndex]])),
      finalizedAt: new Date(Date.UTC(2026, 11, 3 + index * 7)).toISOString(),
    }
  })
  return league
}
