import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { readAuthCallback } from './auth'
import { cloudLeagueStore } from './leagues'
import { readSharedLeagueHash, sharedLeagueHash } from './routes'

describe('GitHub Pages cloud URLs', () => {
  const base = 'https://sloj88.github.io/the-turn/'
  const token = 'ab'.repeat(32)

  it('keeps the hash route when removing an auth code', () => {
    const route = sharedLeagueHash(token)
    expect(readSharedLeagueHash(route)).toBe(token)
    expect(readAuthCallback(`${base}?code=one-use&view=season${route}`)).toEqual({
      code: 'one-use', flowId: null, failed: false, cleanUrl: `${base}?view=season${route}`,
    })
    expect(readAuthCallback(`${base}${route}`)).toBeNull()
    expect(readSharedLeagueHash('#/shared/invalid')).toBeNull()
  })

  it('removes callback errors from either URL location', () => {
    for (const suffix of ['?error_code=otp_expired', '#error=access_denied&error_description=expired']) {
      expect(readAuthCallback(base + suffix)).toMatchObject({ failed: true, cleanUrl: base })
    }
  })
})

describe('cloud league store', () => {
  it('uses the expected revision and propagates a stale-write error', async () => {
    const error = { code: 'PT409', message: 'Night changed. Reload before saving.' }
    const rpc = vi.fn().mockResolvedValue({ data: null, error })
    const store = cloudLeagueStore({ rpc } as unknown as SupabaseClient)
    await expect(store.recordResult('season', 'night-1', 3, { individualScores: { a: 40 } })).rejects.toEqual(error)
    expect(rpc).toHaveBeenCalledWith('turn_record_result', {
      p_season: 'season', p_night: 'night-1', p_expected: 3, p_individual: { a: 40 }, p_team: {},
    })
  })

  it('treats an unavailable shared league as null', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null })
    await expect(cloudLeagueStore({ rpc } as unknown as SupabaseClient).loadShared('bad')).resolves.toBeNull()
    expect(rpc).toHaveBeenCalledWith('turn_get_shared', { p_token: 'bad' })
  })
})
