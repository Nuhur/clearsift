import { describe, expect, it } from 'vitest'
import { summaryParts } from './summary'

describe('summaryParts', () => {
  it('counts each result in order, leaving out zeros', () => {
    const parts = summaryParts(['Fails', 'Passes', 'Passes', "Couldn't be read"])
    expect(parts.map((p) => p.text)).toEqual(['2 pass', '1 fails', "1 couldn't be read"])
  })

  it('uses singular words for one', () => {
    expect(summaryParts(['Passes', 'Check by hand']).map((p) => p.text)).toEqual([
      '1 passes',
      '1 to check by hand',
    ])
  })

  it('is empty with nothing to count', () => {
    expect(summaryParts([])).toEqual([])
  })
})
