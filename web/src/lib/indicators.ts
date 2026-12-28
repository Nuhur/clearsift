// standard price indicators, worked out from daily closes, oldest first

/** The average of the last n values, or null if there aren't enough. */
export function sma(values: number[], n: number): number | null {
  if (n <= 0 || values.length < n) return null
  let sum = 0
  for (let i = values.length - n; i < values.length; i += 1) sum += values[i]
  return sum / n
}

/** An exponential moving average for every value, seeded with the first one. */
export function emaSeries(values: number[], n: number): number[] {
  if (values.length === 0) return []
  const k = 2 / (n + 1)
  const out = [values[0]]
  for (let i = 1; i < values.length; i += 1) out.push(values[i] * k + out[i - 1] * (1 - k))
  return out
}

/** Wilder's relative strength index over n days, from 0 to 100, or null if too few closes. */
export function rsi(values: number[], n = 14): number | null {
  if (values.length < n + 1) return null
  let gain = 0
  let loss = 0
  for (let i = 1; i <= n; i += 1) {
    const move = values[i] - values[i - 1]
    if (move > 0) gain += move
    else loss -= move
  }
  gain /= n
  loss /= n
  // Wilder smooths each day in, so older moves fade rather than drop off a cliff
  for (let i = n + 1; i < values.length; i += 1) {
    const move = values[i] - values[i - 1]
    gain = (gain * (n - 1) + Math.max(move, 0)) / n
    loss = (loss * (n - 1) + Math.max(-move, 0)) / n
  }
  if (loss === 0) return gain === 0 ? 50 : 100
  return 100 - 100 / (1 + gain / loss)
}

export interface Macd {
  macd: number
  signal: number
  // macd minus signal: above zero means the shorter average is pulling ahead
  histogram: number
}

/** MACD with the usual 12, 26 and 9 day settings, or null with under a few months of closes. */
export function macd(values: number[]): Macd | null {
  if (values.length < 35) return null
  const fast = emaSeries(values, 12)
  const slow = emaSeries(values, 26)
  const line = fast.map((f, i) => f - slow[i])
  const signal = emaSeries(line, 9)
  const last = line.length - 1
  return { macd: line[last], signal: signal[last], histogram: line[last] - signal[last] }
}

/** How far the price moved over the last n trading days, as a fraction. */
export function change(values: number[], n: number): number | null {
  if (values.length <= n) return null
  const before = values[values.length - 1 - n]
  return before === 0 ? null : values[values.length - 1] / before - 1
}

/** The 12 month move leaving out the last month, the usual way to measure momentum. */
export function momentum12to1(values: number[]): number | null {
  if (values.length <= 252) return null
  const yearAgo = values[values.length - 1 - 252]
  const monthAgo = values[values.length - 1 - 21]
  return yearAgo === 0 ? null : monthAgo / yearAgo - 1
}

/** Yearly volatility from the last n days of moves, as a fraction (0.3 is 30%). */
export function volatility(values: number[], n = 30): number | null {
  if (values.length <= n) return null
  const moves: number[] = []
  for (let i = values.length - n; i < values.length; i += 1) {
    moves.push(Math.log(values[i] / values[i - 1]))
  }
  const mean = moves.reduce((a, b) => a + b, 0) / moves.length
  const variance = moves.reduce((a, b) => a + (b - mean) ** 2, 0) / (moves.length - 1)
  // about 252 trading days a year
  return Math.sqrt(variance) * Math.sqrt(252)
}
