import { describe, expect, it } from 'vitest'
import { safeUrl, timeAgo } from './news'

const now = new Date('2026-06-01T12:00:00Z')

describe('timeAgo', () => {
  it('counts minutes, hours and days', () => {
    expect(timeAgo('2026-06-01T11:59:40Z', now)).toBe('Just now')
    expect(timeAgo('2026-06-01T11:15:00Z', now)).toBe('45 minutes ago')
    expect(timeAgo('2026-06-01T09:00:00Z', now)).toBe('3 hours ago')
    expect(timeAgo('2026-05-31T12:00:00Z', now)).toBe('1 day ago')
  })

  it('gives a date for old stories and nothing for missing ones', () => {
    expect(timeAgo('2026-01-02T12:00:00Z', now)).toBe('2 Jan 2026')
    expect(timeAgo(null, now)).toBeNull()
    expect(timeAgo('soon', now)).toBeNull()
  })
})

describe('safeUrl', () => {
  it('keeps web links and drops anything else', () => {
    expect(safeUrl('https://example.com/a')).toBe('https://example.com/a')
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('not a link')).toBeNull()
  })
})
