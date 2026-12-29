import { describe, expect, it } from 'vitest'
import { reportLinks, requestUrl } from './links'

describe('reportLinks', () => {
  it('points US listings at the SEC and the company site', () => {
    const links = reportLinks('AAPL', 'Apple Inc.', 'https://www.apple.com', false)
    expect(links.map((l) => l.url)).toEqual([
      expect.stringContaining('sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=AAPL'),
      'https://www.apple.com',
    ])
  })

  it('uses the company site for other listings', () => {
    const links = reportLinks('VOD.L', 'Vodafone', 'https://www.vodafone.com', false)
    expect(links.map((l) => l.url)).toEqual(['https://www.vodafone.com'])
  })

  it('falls back to a search when there is no site', () => {
    const [link] = reportLinks('7203.T', 'Toyota Motor', null, false)
    expect(link.url).toContain('Toyota%20Motor%20annual%20report')
  })
})

describe('requestUrl', () => {
  it('fills in a GitHub issue for the ticker', () => {
    const url = new URL(requestUrl('TSLA'))
    expect(url.pathname).toBe('/Nuhur/clearsift/issues/new')
    expect(url.searchParams.get('title')).toBe('Add TSLA to the website')
  })
})
