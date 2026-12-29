import type { FilingOut } from '../api'

// the project's own GitHub, where requests for new stocks go
export const REPO_URL = 'https://github.com/Nuhur/clearsift'

/** A new GitHub issue asking for a ticker to be added, filled in already. */
export function requestUrl(ticker: string): string {
  const query = new URLSearchParams({
    title: `Add ${ticker} to the website`,
    body: `Please add ${ticker} to the live demo's list.\n\nCompany name (if you know it): \nWhere it's listed (if you know): `,
    labels: 'stock request',
  })
  return `${REPO_URL}/issues/new?${query}`
}

export interface ReportLink {
  label: string
  url: string
  // shown under the link, says what's there
  detail: string
}

export interface ReportSources {
  ticker: string
  name: string
  isFund: boolean
  filings: FilingOut[]
  website: string | null | undefined
  irWebsite: string | null | undefined
}

// tickers with a dot are listed outside the US, e.g. VOD.L or 7203.T
function listedInUs(ticker: string): boolean {
  return !ticker.includes('.') && !ticker.startsWith('^')
}

function day(text: string): string {
  return new Date(`${text}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function filingLink(filing: FilingOut): ReportLink {
  const what = filing.kind === 'annual' ? 'Latest annual report' : 'Latest quarterly report'
  const covers = filing.period ? ` for the period to ${day(filing.period)}` : ''
  return {
    label: what,
    url: filing.url,
    detail: `The ${filing.form}${covers}, filed ${day(filing.filed)}. The company's own full accounts, straight from the SEC.`,
  }
}

/** Where the company's own accounts are: the real filings first, then its own pages. */
export function reportLinks(sources: ReportSources): ReportLink[] {
  const { ticker, name, isFund, filings, website, irWebsite } = sources
  const links: ReportLink[] = filings.map(filingLink)
  if (irWebsite) {
    links.push({
      label: 'Investor relations page',
      url: irWebsite,
      detail: 'The company’s own page for its annual reports, results and presentations.',
    })
  }
  if (listedInUs(ticker)) {
    links.push({
      label:
        filings.length > 0
          ? 'Every filing on EDGAR'
          : isFund
            ? 'Filings with the SEC'
            : 'Annual and quarterly reports',
      url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(ticker)}&type=10-&dateb=&owner=include&count=40`,
      detail: isFund
        ? 'The fund’s prospectus and holdings filings, on the SEC’s EDGAR site.'
        : 'All of its 10-K and 10-Q filings on the SEC’s EDGAR site. Companies from outside the US file a 20-F instead.',
    })
  }
  if (website && !irWebsite) {
    links.push({
      label: isFund ? 'The fund’s own site' : 'The company’s own site',
      url: website,
      detail: isFund
        ? 'Factsheets and the full list of holdings.'
        : 'Look for an investors or investor relations page for the annual report.',
    })
  }
  if (!listedInUs(ticker) && !website && !irWebsite) {
    links.push({
      label: 'Find the annual report',
      url: `https://duckduckgo.com/?q=${encodeURIComponent(`${name} annual report investor relations`)}`,
      detail: 'A web search for the company’s investor page, since Yahoo has no website for it.',
    })
  }
  if (!isFund) {
    links.push({
      label: 'These figures on Yahoo Finance',
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/financials/`,
      detail:
        'Every line of the income statement, balance sheet and cash flow, where Clearsift gets them.',
    })
  }
  return links
}
