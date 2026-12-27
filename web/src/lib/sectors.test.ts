import { describe, expect, it } from 'vitest'
import { verdict } from './fixtures'
import { monogram, sectorLook, sectorOf } from './sectors'

describe('monogram', () => {
  it('takes the first two letters before any exchange suffix', () => {
    expect(monogram('AAPL')).toBe('AA')
    expect(monogram('VOD.L')).toBe('VO')
    expect(monogram('BRK-B')).toBe('BR')
    expect(monogram('V')).toBe('V')
  })
})

describe('sectorOf', () => {
  it('uses the sector, or Funds, or Other', () => {
    expect(sectorOf(verdict().details)).toBe('Technology')
    expect(sectorOf(verdict({}, { is_fund: true }).details)).toBe('Funds')
    expect(sectorOf(verdict({}, { sector: null }).details)).toBe('Other')
  })
})

describe('sectorLook', () => {
  it('gives each sector its own icon and a plain one for unknown sectors', () => {
    expect(sectorLook('Energy').icon).toBe('flame')
    expect(sectorLook('Made up').icon).toBe('dot')
  })
})
