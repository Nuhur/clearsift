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

// tickers with a dot are listed outside the US, e.g. VOD.L or 7203.T
function listedInUs(ticker: string): boolean {
  return !ticker.includes('.') && !ticker.startsWith('^')
}

/** Where to read the company's own reports: the SEC for US listings, its own site otherwise. */
export function reportLinks(
  ticker: string,
  name: string,
  website: string | null | undefined,
  isFund: boolean,
): ReportLink[] {
  const links: ReportLink[] = []
  if (listedInUs(ticker)) {
    links.push({
      label: isFund ? 'Filings with the SEC' : 'Annual and quarterly reports',
      url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(ticker)}&type=10-&dateb=&owner=include&count=40`,
      detail: isFund
        ? 'The fund’s prospectus and holdings filings, on the SEC’s EDGAR site.'
        : 'The 10-K and 10-Q filings these figures come from, on the SEC’s EDGAR site. Companies from outside the US file a 20-F instead.',
    })
  }
  if (website) {
    links.push({
      label: isFund ? 'The fund’s own site' : 'The company’s own site',
      url: website,
      detail: isFund
        ? 'Factsheets and the full list of holdings.'
        : 'Look for an investors or investor relations page for the annual report.',
    })
  }
  if (!listedInUs(ticker) && !website) {
    links.push({
      label: 'Find the annual report',
      url: `https://duckduckgo.com/?q=${encodeURIComponent(`${name} annual report investor relations`)}`,
      detail: 'A web search for the company’s investor page, since Yahoo has no website for it.',
    })
  }
  return links
}
