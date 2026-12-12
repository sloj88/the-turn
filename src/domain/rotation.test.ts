import { describe, expect, it } from 'vitest'
import { generateTeams, validateAssignments, validateTeamConfiguration } from './rotation'
const players = (count: number) => Array.from({ length: count }, (_, index) => ({ id: String.fromCharCode(65 + index), name: `Player ${index + 1}` }))
describe('team rotation', () => {
  it('generates requested four-player pairings', () => {
    expect(generateTeams(players(4), 2, 1).map(team => team.playerIds)).toEqual([['A', 'B'], ['C', 'D']])
    expect(generateTeams(players(4), 2, 2).map(team => team.playerIds)).toEqual([['A', 'C'], ['B', 'D']])
    expect(generateTeams(players(4), 2, 3).map(team => team.playerIds)).toEqual([['A', 'D'], ['B', 'C']])
    expect(generateTeams(players(4), 2, 4).map(team => team.playerIds)).toEqual([['A', 'B'], ['C', 'D']])
  })
  it('assigns every player once in larger rosters', () => { const roster = players(8); expect(validateAssignments(generateTeams(roster, 2, 4), roster, 2)).toBeNull() })
  it('rejects invalid configurations', () => { expect(validateTeamConfiguration(5, 2)).toMatch(/cannot be divided/); expect(() => generateTeams(players(5), 2, 1)).toThrow() })
})
