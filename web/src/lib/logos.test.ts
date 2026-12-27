import { describe, expect, it } from 'vitest'
import { logoUrls } from './logos'

describe('logoUrls', () => {
  it('asks each service for the ticker, tidied up', () => {
    const urls = logoUrls(' aapl ')
    expect(urls).toHaveLength(2)
    expect(urls.every((url) => url.includes('AAPL'))).toBe(true)
  })

  it('keeps odd characters from breaking the address', () => {
    expect(logoUrls('^GSPC')[0]).toContain('%5EGSPC')
  })
})
