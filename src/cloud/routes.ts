const tokenPattern = /^[0-9a-f]{64}$/

export function sharedLeagueHash(token: string): string {
  if (!tokenPattern.test(token)) throw new Error('Invalid share token')
  return `#/shared/${token}`
}

export function readSharedLeagueHash(hash: string): string | null {
  return /^#\/shared\/([0-9a-f]{64})$/.exec(hash)?.[1] ?? null
}
