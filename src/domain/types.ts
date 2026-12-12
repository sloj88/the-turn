export type Id = string
export type ChampionshipDirection = 'lowest' | 'highest'
export type CompetitionKind = 'individual' | 'team'

export interface Player { id: Id; name: string }
export interface TeamAssignment { id: Id; playerIds: Id[] }
export interface CompetitionConfig {
  kind: CompetitionKind
  enabled: boolean
  holes: number
  teamSize?: number
  points: number[]
}
export interface SeasonConfig {
  direction: ChampionshipDirection
  tiePolicy: 'split'
  assignmentMode: 'automatic' | 'manual'
  competitions: Record<CompetitionKind, CompetitionConfig>
}
export interface RoundResult {
  source: 'manual'
  individualScores?: Record<Id, number>
  teamScores?: Record<Id, number>
  finalizedAt?: string
}
export interface LeagueNight {
  id: Id
  number: number
  date?: string
  course?: string
  teams: TeamAssignment[]
  result?: RoundResult
}
export interface Season {
  id: Id
  name: string
  startDate?: string
  players: Player[]
  config: SeasonConfig
  nights: LeagueNight[]
}
export interface League { id: Id; name: string; season: Season }

export interface Standing {
  playerId: Id
  individualPoints: number
  teamPoints: number
  totalPoints: number
  nightsCompleted: number
  position: number
  behind: number
}
