import { describe, expect, it } from 'vitest'
import { reportLinks, requestUrl } from './links'

const base = { name: 'Apple Inc.', isFund: false, filings: [], website: null, irWebsite: null }

describe('reportLinks', () => {
  it('links straight to the latest annual and quarterly reports when there are some', () => {
    const links = reportLinks({
      ...base,
      ticker: 'AAPL',
      filings: [
        {
          kind: 'annual',
          form: '10-K',
          url: 'https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm',
          filed: '2025-10-31',
          period: '2025-09-27',
        },
      ],
      irWebsite: 'https://investor.apple.com/',
    })
    expect(links[0]).toMatchObject({ label: 'Latest annual report' })
    expect(links[0].detail).toContain('10-K for the period to 27 Sept 2025, filed 31 Oct 2025')
    expect(links.map((l) => l.label)).toEqual([
      'Latest annual report',
      'Investor relations page',
      'Every filing on EDGAR',
      'These figures on Yahoo Finance',
    ])
  })

  it('points US listings without filings at the SEC search and the company site', () => {
    const links = reportLinks({ ...base, ticker: 'AAPL', website: 'https://www.apple.com' })
    expect(links.map((l) => l.url)).toEqual([
      expect.stringContaining('sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=AAPL'),
      'https://www.apple.com',
      'https://finance.yahoo.com/quote/AAPL/financials/',
    ])
  })

  it('uses the company site for other listings', () => {
    const links = reportLinks({ ...base, ticker: 'VOD.L', website: 'https://www.vodafone.com' })
    expect(links.map((l) => l.url)[0]).toBe('https://www.vodafone.com')
  })

  it('falls back to a search when there is no site', () => {
    const [link] = reportLinks({ ...base, ticker: '7203.T', name: 'Toyota Motor' })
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
