import type { Id, LeagueNight, Player, SeasonConfig, Standing } from './types'

export function awardPlacementPoints(scores: Record<Id, number>, points: number[]): Record<Id, number> {
  const entries = Object.entries(scores).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
  const awards: Record<Id, number> = {}
  for (let index = 0; index < entries.length;) {
    const score = entries[index][1]
    let end = index + 1
    while (end < entries.length && entries[end][1] === score) end++
    const occupied = points.slice(index, end)
    const award = occupied.reduce((sum, value) => sum + value, 0) / occupied.length
    for (let cursor = index; cursor < end; cursor++) awards[entries[cursor][0]] = award
    index = end
  }
  return awards
}

export function isNightComplete(night: LeagueNight, players: Player[], config: SeasonConfig): boolean {
  return Boolean(night.result?.finalizedAt) && hasValidScores(night, players, config)
}

export function hasValidScores(night: LeagueNight, players: Player[], config: SeasonConfig): boolean {
  const result = night.result
  if (!result) return false
  if (config.competitions.individual.enabled && !validScorecard(result.individualScores, players)) return false
  if (config.competitions.team.enabled && !validScorecard(result.teamScores, night.teams)) return false
  return true
}

function validScorecard(scores: Record<Id, number> | undefined, entries: { id: Id }[]) {
  return Boolean(scores && entries.length && Object.keys(scores).length === entries.length &&
    entries.every(({ id }) => Object.hasOwn(scores, id) && Number.isInteger(scores[id]) && scores[id] > 0))
}

export function calculateStandings(players: Player[], nights: LeagueNight[], config: SeasonConfig): Standing[] {
  const totals = Object.fromEntries(players.map(player => [player.id, { individual: 0, team: 0, nights: 0 }]))
  for (const night of nights) {
    if (!isNightComplete(night, players, config)) continue
    const result = night.result!
    if (config.competitions.individual.enabled) {
      const awards = awardPlacementPoints(result.individualScores!, config.competitions.individual.points)
      for (const player of players) totals[player.id].individual += awards[player.id]
    }
    if (config.competitions.team.enabled) {
      const awards = awardPlacementPoints(result.teamScores!, config.competitions.team.points)
      for (const team of night.teams) for (const playerId of team.playerIds) totals[playerId].team += awards[team.id]
    }
    for (const player of players) totals[player.id].nights++
  }
  const direction = config.direction === 'lowest' ? 1 : -1
  const sorted = players.map(player => ({
    playerId: player.id,
    individualPoints: totals[player.id].individual,
    teamPoints: totals[player.id].team,
    totalPoints: totals[player.id].individual + totals[player.id].team,
    nightsCompleted: totals[player.id].nights,
  })).sort((a, b) => direction * (a.totalPoints - b.totalPoints) || a.playerId.localeCompare(b.playerId))
  const leader = sorted[0]?.totalPoints ?? 0
  const standings: Standing[] = []
  sorted.forEach((standing, index) => {
    standings.push({
      ...standing,
      position: index === 0 || standing.totalPoints !== sorted[index - 1].totalPoints ? index + 1 : standings[index - 1].position,
      behind: Math.abs(standing.totalPoints - leader),
    })
  })
  return standings
}

export function previewNight(night: LeagueNight, config: SeasonConfig) {
  return {
    individual: night.result?.individualScores ? awardPlacementPoints(night.result.individualScores, config.competitions.individual.points) : {},
    teams: night.result?.teamScores ? awardPlacementPoints(night.result.teamScores, config.competitions.team.points) : {},
  }
}
