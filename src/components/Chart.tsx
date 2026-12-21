import { useEffect, useRef } from 'react'
import { init, use, graphic, type EChartsType, type ComposeOption } from 'echarts/core'
import { LineChart, BarChart, type LineSeriesOption, type BarSeriesOption } from 'echarts/charts'
import {
  TooltipComponent,
  GridComponent,
  type TooltipComponentOption,
  type GridComponentOption,
} from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import {
  companies,
  valueAt,
  fmt,
  metrics,
  inRange,
  unit,
  type Asset,
  type Evidence,
  type Ticker,
  type View,
} from '../finance'

use([GridComponent, TooltipComponent, LineChart, BarChart, SVGRenderer])
type Option = ComposeOption<
  LineSeriesOption | BarSeriesOption | TooltipComponentOption | GridComponentOption
>

type Props = {
  assets: Asset[]
  view: View
  onEvidence: (e: Evidence) => void
  highlight?: Ticker
}

export default function Chart({ assets, view, onEvidence, highlight }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType | null>(null)
  const { metric, diff, bar } = view
  useEffect(() => {
    const container = host.current!
    const instance = init(container, null, { renderer: 'svg' })
    chart.current = instance
    const dates = inRange(view)
    const yy = dates.map(String)
    const u = unit(metric, diff)
    function draw() {
      const pocket = container.clientWidth < 550
      const series = assets.map((asset): BarSeriesOption | LineSeriesOption => {
        const { name, color } = companies[asset.id]
        const data = dates.map((year) => valueAt({ asset, year, metric, diff }))
        const common = {
          name,
          data,
          color,
          emphasis: { focus: 'series' as const },
          blur: { itemStyle: { opacity: 0.25 } },
        }
        if (bar)
          return {
            ...common,
            type: 'bar',
            barMaxWidth: 44,
            barGap: '12%',
            itemStyle: { borderRadius: [3, 3, 0, 0] },
          }
        return {
          ...common,
          type: 'line',
          smooth: 0.28,
          smoothMonotone: 'x',
          symbol: 'circle',
          symbolSize: pocket ? 6 : 8,
          showAllSymbol: true,
          itemStyle: { color: '#fff', borderColor: color, borderWidth: 2.5 },
          lineStyle: { width: 2.8, color },
          endLabel: {
            show: !pocket && data.at(-1) !== null,
            distance: 12,
            color,
            fontSize: 13,
            fontWeight: 600,
            formatter: (p) => fmt(Number(p.value), u === '%' ? '%' : ''),
          },
          labelLayout: { moveOverlap: 'shiftY' },
          areaStyle: {
            origin: 'start',
            color: new graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: color + '30' },
              { offset: 1, color: color + '01' },
            ]),
          },
        }
      })
      const option: Option = {
        animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        animationDuration: 450,
        animationDurationUpdate: 0,
        textStyle: { fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, Arial, sans-serif' },
        grid: {
          top: 18,
          bottom: 32,
          left: pocket ? 46 : 56,
          right: pocket ? 18 : bar ? 14 : 84,
          outerBoundsMode: 'none',
        },
        xAxis: {
          type: 'category',
          data: yy,
          boundaryGap: bar,
          axisTick: { show: false },
          axisLine: { show: false },
          axisLabel: {
            color: '#788599',
            margin: 16,
            fontSize: 12,
            interval: 0,
            formatter: (s) => (pocket && dates.length > 5 ? '’' + s.slice(-2) : s),
          },
        },
        yAxis: {
          type: 'value',
          splitNumber: 5,
          axisLabel: {
            color: '#788599',
            margin: 14,
            fontSize: 12,
            formatter: (v: number) =>
              v.toLocaleString('en-US', { maximumFractionDigits: 2 }) + (u === '%' ? '%' : ''),
          },
          splitLine: { lineStyle: { type: [4, 4], color: '#DFE5EE' } },
        },
        tooltip: {
          trigger: 'axis',
          confine: true,
          borderColor: '#e2e7ef',
          padding: 14,
          extraCssText: 'border-radius:10px;box-shadow:0 5px 24px #172a5014',
          axisPointer: {
            type: bar ? 'shadow' : 'line',
            lineStyle: { color: '#99A8C2', type: 'dashed' },
          },
          formatter: (params) => {
            const point = Array.isArray(params) ? params[0] : params
            if (!point) return ''
            const year = dates[point.dataIndex]
            return (
              '<b>FY ' +
              year +
              ' · ' +
              metrics[metric] +
              (diff ? '同比' : '') +
              '</b>' +
              assets
                .map((asset) => {
                  const c = companies[asset.id]
                  return `<div style="margin-top:6px;display:flex;gap:20px;justify-content:space-between"><span><span style="color:${c.color}">●</span> ${c.name}</span><b>${fmt(valueAt({ asset, year, metric, diff }), u, diff)}</b></div>`
                })
                .join('') +
              '<div style="font-size:11px;color:#738198;margin-top:8px">点击数据点核对财报</div>'
            )
          },
        },
        series,
      }
      instance.setOption(option, { notMerge: true })
    }
    draw()
    const ro = new ResizeObserver(() => {
      if (
        instance.getWidth() === container.clientWidth &&
        instance.getHeight() === container.clientHeight
      )
        return
      instance.resize()
      draw()
    })
    ro.observe(container)
    instance.on('click', 'series', (p) => {
      const asset = assets[p.seriesIndex!]
      if (asset && dates[p.dataIndex]) onEvidence({ asset, year: dates[p.dataIndex], metric, diff })
    })
    return () => {
      ro.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [assets, view, metric, diff, bar, onEvidence])

  useEffect(() => {
    chart.current?.dispatchAction({ type: 'downplay' })
    if (highlight)
      chart.current?.dispatchAction({ type: 'highlight', seriesName: companies[highlight].name })
  }, [highlight])

  return (
    <div
      className="chart"
      role="img"
      aria-label={`${view.start} 至 ${view.end} 年${metrics[metric]}${diff ? '同比' : ''}对比图，数据见下方历年明细`}
      ref={host}
    />
  )
}
