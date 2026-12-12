import { describe, expect, it } from 'vitest'
import { createDemoLeague, createLeague, updateNightCourse } from '../data'
import { validateTeamConfiguration } from './rotation'
import { calculateStandings, hasValidScores, isNightComplete } from './scoring'
import { parsePoint, placementError } from './validation'

const setup = {
  leagueName: 'My League', seasonName: 'Season One', playerNames: ['A', 'B', 'C', 'D'],
  nights: 9, individual: true, team: true, holes: 9, teamSize: 2,
  direction: 'lowest' as const, manualTeams: false,
}

describe('season setup validation', () => {
  it.each([NaN, Infinity, 0, 1.5, 53])('rejects unsupported night counts (%s)', nights => {
    expect(() => createLeague({ ...setup, nights })).toThrow(/whole-number range/)
  })

  it.each([NaN, Infinity, 0, 2.5, 37])('rejects unsupported hole counts (%s)', holes => {
    expect(() => createLeague({ ...setup, holes })).toThrow(/whole-number range/)
  })

  it.each([NaN, Infinity, 1, 2.5, 5])('rejects invalid team sizes (%s)', teamSize => {
    expect(validateTeamConfiguration(4, teamSize)).not.toBeNull()
    expect(() => createLeague({ ...setup, teamSize })).toThrow()
  })

  it('rejects missing or invalid points without converting them to zero', () => {
    for (const input of ['', ' ', 'abc', '-1', 'Infinity']) {
      expect(placementError([parsePoint(input), 3], 2, 'lowest')).not.toBeNull()
    }
    expect(() => createLeague({ ...setup, teamPoints: [1] })).toThrow(/every place/)
    expect(() => createLeague({ ...setup, teamPoints: [3, 1] })).toThrow(/increase/)
    expect(createLeague({ ...setup, direction: 'highest', teamPoints: [2.5, 0] }).season.config.competitions.team.points).toEqual([2.5, 0])
  })
})

describe('finalized league nights', () => {
  it.each([NaN, Infinity, 0, -1, 40.5])('rejects an invalid stroke total (%s) in either format', strokes => {
    const { season } = createDemoLeague()
    for (const group of ['individualScores', 'teamScores'] as const) {
      const night = structuredClone(season.nights[0])
      const scores = night.result![group]!
      scores[Object.keys(scores)[0]] = strokes
      expect(hasValidScores(night, season.players, season.config)).toBe(false)
      expect(isNightComplete(night, season.players, season.config)).toBe(false)
      expect(calculateStandings(season.players, [night], season.config).every(row => row.nightsCompleted === 0)).toBe(true)
    }
  })

  it('preserves finalized scores, standings and team assignments when a course is corrected', () => {
    const league = createDemoLeague()
    const { players, nights, config } = league.season
    const amended = updateNightCourse(league, nights[0].id, '  New course  ')
    expect(amended.season.nights[0]).toEqual({ ...nights[0], course: 'New course' })
    expect(nights[0].course).toBe('North Star Golf Club')
    expect(calculateStandings(players, amended.season.nights, config)).toEqual(calculateStandings(players, nights, config))
    expect(updateNightCourse(amended, nights[0].id, ' ').season.nights[0].course).toBeUndefined()
  })
})
