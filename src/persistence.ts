import type { League } from './domain/types'

const USER_KEY = 'the-turn:user-league:v1'
const DEMO_KEY = 'the-turn:demo-league:v1'

function read(key: string): League | null {
  try {
    const value = localStorage.getItem(key)
    if (!value) return null
    const parsed = JSON.parse(value) as League
    return parsed?.season?.players && Array.isArray(parsed.season.nights) ? parsed : null
  } catch { return null }
}

export const leagueStore = {
  loadUser: () => read(USER_KEY),
  loadDemo: () => read(DEMO_KEY),
  saveUser: (league: League) => localStorage.setItem(USER_KEY, JSON.stringify(league)),
  saveDemo: (league: League) => localStorage.setItem(DEMO_KEY, JSON.stringify(league)),
  clearUser: () => localStorage.removeItem(USER_KEY),
  clearDemo: () => localStorage.removeItem(DEMO_KEY),
}
