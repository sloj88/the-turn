import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDemoLeague, createLeague } from './data'
const memory = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => memory.set(key, value), removeItem: (key: string) => memory.delete(key) })
vi.stubGlobal('crypto', { randomUUID: () => 'test-id' })
describe('persistence', () => {
  beforeEach(() => memory.clear())
  it('isolates demo and user data and tolerates invalid storage', async () => {
    const { leagueStore } = await import('./persistence')
    const user = createLeague({ leagueName: 'Mine', seasonName: '2027', playerNames: ['A','B','C'], nights: 2, individual: true, team: false, holes: 9, teamSize: 2, direction: 'lowest', manualTeams: false })
    leagueStore.saveUser(user); leagueStore.saveDemo(createDemoLeague())
    expect(leagueStore.loadUser()?.name).toBe('Mine'); expect(leagueStore.loadDemo()?.name).toBe('The Winter League')
    leagueStore.clearDemo(); expect(leagueStore.loadUser()?.name).toBe('Mine')
    memory.set('the-turn:user-league:v1', '{bad json'); expect(leagueStore.loadUser()).toBeNull()
  })
})
