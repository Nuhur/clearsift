import { describe, expect, it } from 'vitest'
import { earningsEvent, earningsText } from './calendar'

describe('earningsEvent', () => {
  it('makes an all-day event on the results date', () => {
    const text = earningsEvent(
      'AAPL',
      'Apple, Inc.',
      '2027-01-28',
      new Date('2026-12-29T10:00:00Z'),
    )
    expect(text).toContain('DTSTART;VALUE=DATE:20270128')
    expect(text).toContain('DTEND;VALUE=DATE:20270129')
    expect(text).toContain('SUMMARY:AAPL results')
    // commas are special in calendar files
    expect(text).toContain('Apple\\, Inc.')
    expect(text.split('\r\n')[0]).toBe('BEGIN:VCALENDAR')
  })

  it('rolls over the end of a month', () => {
    expect(earningsEvent('X', 'X', '2027-01-31', new Date())).toContain('DTEND;VALUE=DATE:20270201')
  })
})

describe('earningsText', () => {
  it('says how far away it is', () => {
    const today = new Date('2026-12-29T09:00:00Z')
    expect(earningsText('2026-12-30', today).away).toBe('tomorrow')
    expect(earningsText('2027-01-28', today)).toEqual({ date: 'Thu 28 Jan', away: 'in 30 days' })
  })
})
