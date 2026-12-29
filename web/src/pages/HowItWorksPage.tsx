import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { HEADLINE, PANEL, PANEL_TITLE } from '../components/Block'
import { usePageTitle } from '../usePageTitle'

// the limits in config.yaml, written out for people rather than for the code
const LIMITS = [
  {
    rule: 'Interest-bearing debt',
    aaoifi: 'under 30% of market value',
    index: 'under 33% of total assets',
  },
  {
    rule: 'Cash and interest-earning investments',
    aaoifi: 'under 30% of market value',
    index: 'under 33% of total assets',
  },
  {
    rule: 'Cash plus money owed to it',
    aaoifi: 'not checked',
    index: 'under 50% (FTSE) or 33% (MSCI) of total assets',
  },
  {
    rule: 'Income from interest and other haram sources',
    aaoifi: 'under 5% of sales',
    index: 'under 5% of sales',
  },
]

const EXCLUDED = [
  'Conventional banks, insurers and lenders',
  'Alcohol, pork and tobacco',
  'Gambling and adult entertainment',
  'Weapons and defence',
]

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={`${PANEL} min-w-0 p-5 sm:p-7`} aria-labelledby={id}>
      <h2 id={id} className={PANEL_TITLE}>
        {title}
      </h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  )
}

/** How a stock gets through, in plain words. */
export function HowItWorksPage() {
  usePageTitle('How screening works')
  return (
    <>
      <div className="max-w-3xl">
        <h1 className={HEADLINE}>How screening works.</h1>
        <p className="mt-4 text-lg text-muted">
          Every stock goes through two gates: what the business does, then three money ratios from
          its latest reports. Fail either and it's out. If a figure is missing or out of date, it
          fails too, so nothing gets through on a guess.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Section id="business" title="First, what the business does">
          <p>
            A company whose main business is haram is out, however good its figures look. That
            covers:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            {EXCLUDED.map((group) => (
              <li key={group}>{group}</li>
            ))}
          </ul>
          <p className="text-muted">
            The check uses the sector and industry Yahoo Finance gives the company. Some industries,
            like restaurants, hotels and supermarkets, are often a mix, so those pass with a note to
            check them by hand.
          </p>
        </Section>

        <Section id="ratios" title="Then, the three ratios">
          <p>
            Even a halal business can carry a lot of interest-bearing debt, or keep its money in
            interest-earning accounts. Scholars allow a little of this, up to these limits:
          </p>
          {/* a phone gets one card per rule, the table needs more width than it has */}
          <dl className="space-y-3 sm:hidden">
            {LIMITS.map((row) => (
              <div key={row.rule} className="rounded-xl bg-paper p-3">
                <dt className="font-bold text-ink">{row.rule}</dt>
                <dd className="mt-1 text-sm">
                  <span className="font-bold">AAOIFI:</span> {row.aaoifi}
                </dd>
                <dd className="text-sm">
                  <span className="font-bold">FTSE and MSCI:</span> {row.index}
                </dd>
              </div>
            ))}
          </dl>
          <div className="-mx-1 hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[30rem] text-left text-sm">
              <thead className="text-muted">
                <tr>
                  <th scope="col" className="px-1 py-2 font-bold">
                    Ratio
                  </th>
                  <th scope="col" className="px-1 py-2 font-bold">
                    AAOIFI
                  </th>
                  <th scope="col" className="px-1 py-2 font-bold">
                    FTSE and MSCI
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line2">
                {LIMITS.map((row) => (
                  <tr key={row.rule}>
                    <th scope="row" className="px-1 py-2 font-bold text-ink">
                      {row.rule}
                    </th>
                    <td className="px-1 py-2">{row.aaoifi}</td>
                    <td className="px-1 py-2">{row.index}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            For US-listed companies, the figures are checked against the annual report they file
            with the SEC. Where the filing and Yahoo Finance differ, the stricter one is used, so a
            stock never gets through on the more flattering number.
          </p>
          <p className="text-muted">
            Clearsift goes by AAOIFI, the standard most scholars and Islamic banks use. The stock
            page also shows what FTSE and MSCI, used by many Islamic index funds, would say.
          </p>
        </Section>

        <Section id="by-hand" title="What check by hand means">
          <p>
            It passes on the figures, but something needs a person to look. Usually one of these:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>the industry is a mix of halal and haram work</li>
            <li>the latest report doesn't split out interest income, so an older year is used</li>
            <li>it's a fund that hasn't been added to your list of approved Sharia funds yet</li>
          </ul>
          <p>
            The stock page says which one, and links to the company's reports so you can check the
            figure yourself.
          </p>
        </Section>

        <Section id="purifying" title="Purifying dividends">
          <p>
            A company that passes can still earn a little from interest. The share of its income
            that came from that is the share of each dividend to give to charity.
          </p>
          <p>
            For example, if 2% of a company's income was interest and you got a £50 dividend, you'd
            give away £1. Clearsift rounds up, never down, and adds it up across your portfolio.
          </p>
          <p className="text-muted">
            Selling at a profit is a separate question that scholars differ on. Ask yours.
          </p>
        </Section>
      </div>

      <div className={`${PANEL} mt-6 p-5 sm:p-7`}>
        <p className="font-bold text-ink">What this isn't</p>
        <p className="mt-1">
          It's a tool for narrowing down, not a fatwa, and not advice on what to buy. Figures come
          from Yahoo Finance and can be wrong or late. For a ruling on your own situation, ask a
          qualified scholar.
        </p>
        <Link
          to="/"
          className="mt-4 inline-block font-bold text-lapis underline underline-offset-4"
        >
          Back to Discover
        </Link>
      </div>
    </>
  )
}
