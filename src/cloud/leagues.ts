import type { SupabaseClient } from '@supabase/supabase-js'
import type { Id, League, LeagueNight, RoundResult } from '../domain/types'

export interface OwnedLeague {
  league: League
  nightRevisions: Record<Id, number>
  sharingEnabled: boolean
}

interface SeasonSummary {
  league_id: Id
  league_name: string
  season_id: Id
  season_name: string
}

// The local store continues to own browser data. Cloud reads return the same
// League domain model, with revision metadata kept separately for owner writes.
export function cloudLeagueStore(client: SupabaseClient) {
  async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await client.rpc(name, args)
    if (error) throw error
    return data as T
  }

  return {
    create: (league: League) => call<Id>('turn_create_league', { p_league: league }),
    listOwned: () => call<SeasonSummary[]>('turn_list_seasons'),
    loadOwned: (seasonId: Id) => call<OwnedLeague | null>('turn_get_owned', { p_season: seasonId }),
    loadShared: (token: string) => call<League | null>('turn_get_shared', { p_token: token }),
    updateNight: (seasonId: Id, nightId: Id, revision: number,
      changes: Pick<LeagueNight, 'course' | 'date'> & { teams?: LeagueNight['teams'] }) =>
      call<number>('turn_update_night', {
        p_season: seasonId, p_night: nightId, p_expected: revision,
        p_course: changes.course ?? null, p_date: changes.date ?? null, p_teams: changes.teams ?? null,
      }),
    recordResult: (seasonId: Id, nightId: Id, revision: number,
      scores: Pick<RoundResult, 'individualScores' | 'teamScores'>) =>
      call<number>('turn_record_result', {
        p_season: seasonId, p_night: nightId, p_expected: revision,
        p_individual: scores.individualScores ?? {}, p_team: scores.teamScores ?? {},
      }),
    setSharing: (seasonId: Id, enabled: boolean) =>
      call<string | null>('turn_set_share', { p_season: seasonId, p_enabled: enabled }),
  }
}
