/// <reference types="node" />

import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { env } from 'node:process'
import { createClient } from '@supabase/supabase-js'
import { expect, it } from 'vitest'
import { createLeague } from '../data'
import { calculateStandings } from '../domain/scoring'
import { cloudLeagueStore } from './leagues'

it.runIf(env.TURN_TEST_LOCAL_SUPABASE === '1')('awards team points using roster IDs returned by the Data API', async () => {
  const status = JSON.parse(execFileSync('npx', ['--yes', 'supabase@3.6.0', 'status', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }))
  const url = new URL(status.API_URL)
  if (url.origin !== 'http://127.0.0.1:54321') throw new Error('This regression requires the local Supabase stack')
  const options = { auth: { persistSession: false, autoRefreshToken: false } }
  const admin = createClient(url.origin, status.SECRET_KEY, options)
  const ownerClient = createClient(url.origin, status.PUBLISHABLE_KEY, options)
  const visitor = cloudLeagueStore(createClient(url.origin, status.PUBLISHABLE_KEY, options))

  const email = `standings-${randomUUID()}@example.com`
  const password = randomUUID()
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (created.error) throw created.error
  const session = await ownerClient.auth.signInWithPassword({ email, password })
  if (session.error) throw session.error

  const owner = cloudLeagueStore(ownerClient)
  const fixture = createLeague({
    leagueName: 'Team points regression', seasonName: 'Test season',
    playerNames: ['Ada', 'Ben', 'Cam', 'Drew'], nights: 2,
    individual: false, team: true, holes: 9, teamSize: 2, direction: 'lowest', manualTeams: false,
  })
  const seasonId = await owner.create(fixture)
  await owner.recordResult(seasonId, 'night-2', 0, { teamScores: { 'w2-t1': 38, 'w2-t2': 42 } })
  const token = await owner.setSharing(seasonId, true)
  if (!token) throw new Error('Expected a share token')

  const owned = await owner.loadOwned(seasonId)
  const shared = await visitor.loadShared(token)
  for (const league of [owned?.league, shared]) {
    if (!league) throw new Error('Expected a league from both owner and visitor reads')
    const { players, nights, config } = league.season
    expect(players.map(player => player.id)).toEqual(['player-1', 'player-2', 'player-3', 'player-4'])
    expect(nights[1].teams.map(team => team.playerIds)).toEqual([
      ['player-1', 'player-3'], ['player-2', 'player-4'],
    ])
    const standings = calculateStandings(players, nights, config)
    expect(Object.fromEntries(standings.map(row => [row.playerId, row.teamPoints]))).toEqual({
      'player-1': 1, 'player-2': 3, 'player-3': 1, 'player-4': 3,
    })
  }
}, 30_000)
