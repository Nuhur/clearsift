import type { NewsItemOut } from '../api'
import { IS_STATIC } from '../demo'
import { safeUrl, timeAgo } from '../lib/news'
import { PANEL, PANEL_TITLE } from './Block'

/** The latest headlines about a stock, each opening the original story. */
export function NewsPanel({ news, ticker }: { news: NewsItemOut[]; ticker: string }) {
  const stories = news.filter((story) => safeUrl(story.url) !== null)
  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="news">
      <h2 id="news" className={PANEL_TITLE}>
        In the news
      </h2>
      <p className="mt-1 text-sm text-muted">
        {IS_STATIC
          ? 'The latest headlines from Yahoo Finance as of this morning.'
          : 'The latest headlines from Yahoo Finance.'}{' '}
        Worth reading before you decide, since none of the signals above can see them.
      </p>
      {stories.length === 0 ? (
        <p className="mt-4">No recent headlines for {ticker}.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line2">
          {stories.map((story) => {
            const when = timeAgo(story.published)
            const source = [story.publisher, when].filter(Boolean).join(', ')
            return (
              <li key={story.url}>
                <a
                  href={safeUrl(story.url)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block py-4"
                >
                  <p className="font-bold text-ink group-hover:text-lapis group-hover:underline group-hover:underline-offset-4">
                    {story.title}
                  </p>
                  {story.summary && (
                    <p className="mt-1 line-clamp-2 text-sm text-body">{story.summary}</p>
                  )}
                  {source && <p className="mt-1 text-xs text-muted">{source}</p>}
                </a>
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">Stories open on the publisher's site, in a new tab.</p>
    </section>
  )
}
