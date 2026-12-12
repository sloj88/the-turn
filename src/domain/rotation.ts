import type { Player, TeamAssignment } from './types'

export function validateTeamConfiguration(playerCount: number, teamSize: number): string | null {
  if (!Number.isInteger(teamSize) || teamSize < 2) return 'Team size must be a whole number of at least 2.'
  if (playerCount < teamSize * 2) return 'Team competition requires at least two complete teams.'
  if (playerCount % teamSize !== 0) return `${playerCount} players cannot be divided into teams of ${teamSize}.`
  return null
}

export function generateTeams(players: Player[], teamSize: number, week: number): TeamAssignment[] {
  const error = validateTeamConfiguration(players.length, teamSize)
  if (error) throw new Error(error)
  let ordered = [...players]
  if (players.length === 4 && teamSize === 2) {
    const pairings = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]][(week - 1) % 3]
    return pairings.map((indices, index) => ({ id: `w${week}-t${index + 1}`, playerIds: indices.map(i => players[i].id) }))
  }
  const anchor = ordered[0]
  const rest = ordered.slice(1)
  const shift = (week - 1) % rest.length
  ordered = [anchor, ...rest.slice(shift), ...rest.slice(0, shift)]
  return Array.from({ length: ordered.length / teamSize }, (_, index) => ({
    id: `w${week}-t${index + 1}`,
    playerIds: ordered.slice(index * teamSize, (index + 1) * teamSize).map(player => player.id),
  }))
}

export function validateAssignments(teams: TeamAssignment[], players: Player[], teamSize: number): string | null {
  if (teams.some(team => team.playerIds.length !== teamSize)) return `Every team must have ${teamSize} players.`
  const ids = teams.flatMap(team => team.playerIds)
  if (ids.length !== players.length || new Set(ids).size !== players.length || players.some(player => !ids.includes(player.id))) return 'Every player must appear exactly once.'
  return null
}
