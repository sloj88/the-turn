import { describe, expect, it } from 'vitest'
import { awardPlacementPoints, calculateStandings, isNightComplete } from './scoring'
import type { LeagueNight, Player, SeasonConfig } from './types'

const players: Player[] = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id.toUpperCase() }))
const config: SeasonConfig = {
  direction: 'lowest', tiePolicy: 'split', assignmentMode: 'automatic',
  competitions: {
    individual: { kind: 'individual', enabled: true, holes: 9, points: [1, 2, 3, 4] },
    team: { kind: 'team', enabled: true, holes: 9, teamSize: 2, points: [1, 3] },
  },
}
const teams = [{ id: 't1', playerIds: ['a', 'b'] }, { id: 't2', playerIds: ['c', 'd'] }]
function night(individualScores?: Record<string, number>, teamScores?: Record<string, number>, final = true): LeagueNight {
  return { id: 'n1', number: 1, teams, result: { source: 'manual', individualScores, teamScores, finalizedAt: final ? '2026-01-01' : undefined } }
}

describe('placement scoring', () => {
  it('awards default four-player individual points', () => expect(awardPlacementPoints({ a: 40, b: 44, c: 42, d: 46 }, [1, 2, 3, 4])).toEqual({ a: 1, c: 2, b: 3, d: 4 }))
  it('splits individual ties', () => expect(awardPlacementPoints({ a: 40, b: 42, c: 42, d: 46 }, [1, 2, 3, 4])).toEqual({ a: 1, b: 2.5, c: 2.5, d: 4 }))
  it('splits team ties', () => expect(awardPlacementPoints({ t1: 38, t2: 38 }, [1, 3])).toEqual({ t1: 2, t2: 2 }))
  it('supports configurable schedules and variable counts', () => expect(awardPlacementPoints({ a: 10, b: 20, c: 30 }, [10, 6, 2])).toEqual({ a: 10, b: 6, c: 2 }))
})

describe('standings', () => {
  it('combines individual and per-player team points', () => {
    expect(calculateStandings(players, [night({ a: 40, b: 41, c: 42, d: 43 }, { t1: 38, t2: 40 })], config).map(row => [row.playerId, row.totalPoints])).toEqual([['a', 2], ['b', 3], ['c', 6], ['d', 7]])
  })
  it('shares championship position on ties', () => {
    expect(calculateStandings(players, [night({ a: 40, b: 40, c: 42, d: 42 }, { t1: 38, t2: 38 })], config).filter(row => row.position === 1).map(row => row.playerId)).toEqual(['a', 'b'])
  })
  it('supports highest points wins', () => expect(calculateStandings(players, [night({ a: 40, b: 41, c: 42, d: 43 }, { t1: 38, t2: 40 })], { ...config, direction: 'highest' })[0].playerId).toBe('d'))
  it('ignores incomplete nights', () => {
    const incomplete = night({ a: 40, b: 41 }, { t1: 38, t2: 40 }, false)
    expect(isNightComplete(incomplete, players, config)).toBe(false)
    expect(calculateStandings(players, [incomplete], config).every(row => row.totalPoints === 0)).toBe(true)
  })
  it('recalculates after corrections', () => {
    const before = calculateStandings(players, [night({ a: 40, b: 41, c: 42, d: 43 }, { t1: 38, t2: 40 })], config)
    const after = calculateStandings(players, [night({ a: 44, b: 41, c: 42, d: 43 }, { t1: 41, t2: 39 })], config)
    expect(before[0].playerId).toBe('a'); expect(after[0].playerId).toBe('c')
  })
})
