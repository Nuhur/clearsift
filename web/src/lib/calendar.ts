/** A one-day calendar event for the next results, as an .ics file's text. */
export function earningsEvent(ticker: string, name: string, day: string, now: Date): string {
  const date = day.replaceAll('-', '')
  const next = new Date(`${day}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  const end = next.toISOString().slice(0, 10).replaceAll('-', '')
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  // commas, semicolons and backslashes mean something in .ics text, so escape them
  const clean = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clearsift//Results dates//EN',
    'BEGIN:VEVENT',
    `UID:${ticker}-${date}@clearsift`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${date}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${clean(`${ticker} results`)}`,
    `DESCRIPTION:${clean(`${name} is expected to report results. The date can move, so check nearer the time. Rescreen it afterwards, the new figures can change the halal result.`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** "Thu 29 Jan", plus how far away it is. */
export function earningsText(day: string, today: Date): { date: string; away: string } {
  const when = new Date(`${day}T12:00:00Z`)
  const date = when.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const days = Math.round(
    (Date.UTC(when.getUTCFullYear(), when.getUTCMonth(), when.getUTCDate()) - start) / 86_400_000,
  )
  const away = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
  return { date, away }
}
