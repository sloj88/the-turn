import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createDemoLeague } from './data'
import { LeagueShell } from './LeagueViews'

const props = {
  league: createDemoLeague(),
  label: 'Shared league',
  onHome: () => {},
  onView: () => {},
  notice: 'Read-only access',
}

describe('shared league views', () => {
  it('includes completed scores and upcoming dates without exposing editing controls', () => {
    const page = renderToStaticMarkup(<LeagueShell {...props} view="schedule" />)
    expect(page).toContain('North Star Golf Club')
    expect(page).toContain('Maya 41')
    expect(page).toContain('Pine &amp; Iron Club')
    expect(page).not.toMatch(/Scorecard|Edit course name|Edit date, course/)
  })

  it('keeps score entry and schedule editing for commissioners', () => {
    const page = renderToStaticMarkup(<LeagueShell {...props} view="schedule" edit={{
      saveCourse: () => true, saveResult: () => true, saveSchedule: () => true,
    }} />)
    expect(page).toContain('Scorecard')
    expect(page).toContain('Edit course name')
    expect(page).toContain('Edit date, course')
  })
})
