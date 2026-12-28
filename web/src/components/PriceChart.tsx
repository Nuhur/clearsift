import {
  AreaSeries,
  ColorType,
  CrosshairMode,
  type IChartApi,
  type ISeriesApi,
  LineStyle,
  createChart,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'
import { type ChartPoint } from '../lib/prices'

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

/** Turn a #rrggbb token into the same colour see-through, for the fill under the line. */
function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/** Closing prices as a line with a soft fill, reporting whichever day is hovered. */
export function PriceChart({
  points,
  intraday,
  label,
  onHover,
}: {
  points: ChartPoint[]
  // the day view shows times along the bottom instead of dates
  intraday: boolean
  // read out instead of the picture, for screen readers
  label: string
  onHover: (point: ChartPoint | null) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Area'> | null>(null)
  const hover = useRef(onHover)
  useEffect(() => {
    // the chart is set up once, so it reads the latest handler from here
    hover.current = onHover
  }, [onHover])

  useEffect(() => {
    const element = box.current
    if (element === null) return
    const chart = createChart(element, {
      autoSize: true,
      // credited in a line under the chart instead, so it doesn't sit on top of the line
      layout: { attributionLogo: false },
      // the range buttons do the zooming, so dragging the chart about would only get in the way
      handleScroll: false,
      handleScale: false,
      grid: { vertLines: { visible: false }, horzLines: { visible: false } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.08 } },
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
      crosshair: { mode: CrosshairMode.Magnet },
    })
    const series = chart.addSeries(AreaSeries, {
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerRadius: 5,
      crosshairMarkerBorderWidth: 2,
    })
    chartRef.current = chart
    seriesRef.current = series

    chart.subscribeCrosshairMove((param) => {
      const data = param.seriesData.get(series) as { value?: number } | undefined
      if (param.time === undefined || data?.value === undefined) {
        hover.current(null)
        return
      }
      hover.current({ time: param.time as string | number, value: data.value })
    })

    // the canvas can't use CSS variables, so copy the colours over now and on every theme switch
    const paint = () => {
      const styles = getComputedStyle(document.documentElement)
      const token = (name: string) => styles.getPropertyValue(name).trim()
      const lapis = token('--lapis')
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: 'transparent' },
          textColor: token('--muted'),
          fontFamily: styles.fontFamily,
          fontSize: 12,
        },
        crosshair: {
          vertLine: {
            color: token('--line3'),
            style: LineStyle.Solid,
            labelBackgroundColor: token('--ink'),
          },
          horzLine: { visible: false, labelVisible: false },
        },
      })
      series.applyOptions({
        lineColor: lapis,
        topColor: withAlpha(lapis, 0.22),
        bottomColor: withAlpha(lapis, 0),
        crosshairMarkerBackgroundColor: lapis,
        crosshairMarkerBorderColor: token('--surface'),
      })
    }
    paint()
    const watcher = new MutationObserver(paint)
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    return () => {
      watcher.disconnect()
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [])

  useEffect(() => {
    // the chart library has its own type for times, and both of ours fit it
    seriesRef.current?.setData(points as Parameters<ISeriesApi<'Area'>['setData']>[0])
    chartRef.current?.applyOptions({
      timeScale: { timeVisible: intraday, secondsVisible: false },
      localization: {
        // show the day's times in the visitor's own clock
        timeFormatter: intraday ? (time: number) => TIME.format(new Date(time * 1000)) : undefined,
      },
    })
    chartRef.current?.timeScale().fitContent()
  }, [points, intraday])

  return (
    <div
      ref={box}
      role="img"
      aria-label={label}
      onMouseLeave={() => onHover(null)}
      className="h-64 w-full sm:h-72"
    />
  )
}
