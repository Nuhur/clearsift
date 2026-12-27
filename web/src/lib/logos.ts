// free public logo services, tried in order. If neither has one, the letter tile shows instead
const SOURCES = [
  (symbol: string) => `https://assets.parqet.com/logos/symbol/${symbol}?format=png&size=128`,
  (symbol: string) => `https://financialmodelingprep.com/image-stock/${symbol}.png`,
]

/** The places to look for a company's logo, best first. */
export function logoUrls(ticker: string): string[] {
  const symbol = encodeURIComponent(ticker.trim().toUpperCase())
  return SOURCES.map((source) => source(symbol))
}
