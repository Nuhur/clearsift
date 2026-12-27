import type { StatusWord } from '../status'

export interface SummaryPart {
  word: StatusWord
  count: number
  text: string
}

// pass first and unreadable last, so the strip reads from good news to things to fix
const ORDER: StatusWord[] = ['Passes', 'Check by hand', 'Fails', "Couldn't be read"]

/** Count each result and put each count into words, e.g. "2 fail", skipping the zeros. */
export function summaryParts(words: StatusWord[]): SummaryPart[] {
  return ORDER.map((word) => {
    const count = words.filter((w) => w === word).length
    return { word, count, text: partText(word, count) }
  }).filter((part) => part.count > 0)
}

function partText(word: StatusWord, count: number): string {
  if (word === 'Passes') return `${count} ${count === 1 ? 'passes' : 'pass'}`
  if (word === 'Check by hand') return `${count} to check by hand`
  if (word === 'Fails') return `${count} ${count === 1 ? 'fails' : 'fail'}`
  return `${count} couldn't be read`
}
