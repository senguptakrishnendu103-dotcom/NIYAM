import { describe, expect, it } from 'vitest'
import { evidenceExpiryState } from '../evidenceExpiry'

const today = new Date(2026, 0, 15, 15, 30)

describe('evidenceExpiryState', () => {
  it('returns null when no expiry date is recorded', () => {
    expect(evidenceExpiryState(null, today)).toBeNull()
    expect(evidenceExpiryState('', today)).toBeNull()
    expect(evidenceExpiryState(undefined, today)).toBeNull()
  })

  it('returns null for an invalid calendar date', () => {
    expect(evidenceExpiryState('not-a-date', today)).toBeNull()
  })

  it('flags past dates as expired with a danger tone', () => {
    const state = evidenceExpiryState('2026-01-13', today)
    expect(state).toMatchObject({ className: 'danger', daysRemaining: -2 })
    expect(state?.label).toMatch(/^Expired /)
  })

  it('flags the current day as expiring today with a warning tone', () => {
    expect(evidenceExpiryState('2026-01-15', today)).toEqual({
      label: 'Expires today',
      className: 'warning',
      daysRemaining: 0,
    })
  })

  it('uses singular wording for one day remaining', () => {
    expect(evidenceExpiryState('2026-01-16', today)).toEqual({
      label: 'Expires in 1 day',
      className: 'warning',
      daysRemaining: 1,
    })
  })

  it('warns for dates within the next 30 days', () => {
    expect(evidenceExpiryState('2026-02-14', today)).toEqual({
      label: 'Expires in 30 days',
      className: 'warning',
      daysRemaining: 30,
    })
  })

  it('marks dates beyond 30 days as a success tone', () => {
    const state = evidenceExpiryState('2026-02-15', today)
    expect(state).toMatchObject({ className: 'success', daysRemaining: 31 })
    expect(state?.label).toMatch(/^Expires /)
  })
})
