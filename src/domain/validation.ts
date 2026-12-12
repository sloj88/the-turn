import type { ChampionshipDirection } from './types'

export const MAX_NIGHTS = 52
export const MAX_HOLES = 36

export function wholeNumberInRange(value: number, min: number, max: number) {
  return Number.isInteger(value) && value >= min && value <= max
}

export function parsePoint(value: string): number {
  return value.trim() ? Number(value) : NaN
}

export function validPoint(value: number) {
  return Number.isFinite(value) && value >= 0
}

export function placementError(points: number[], count: number, direction: ChampionshipDirection): string | null {
  if (points.length !== count || !Array.from(points).every(validPoint)) {
    return 'Enter a finite, nonnegative point value for every place.'
  }
  const aligned = points.every((point, index) => index === 0 ||
    (direction === 'lowest' ? point >= points[index - 1] : point <= points[index - 1]))
  return aligned ? null : direction === 'lowest'
    ? 'Points must stay the same or increase down the order.'
    : 'Points must stay the same or decrease down the order.'
}
