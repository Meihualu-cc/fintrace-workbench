export const companies = {
  GOOGL: { name: 'Alphabet', alias: '谷歌 Google', color: '#285EFF' },
  META: { name: 'Meta', alias: '脸书 Facebook', color: '#08AE95' },
  AMZN: { name: 'Amazon', alias: '亚马逊', color: '#FF922B' },
  TSLA: { name: 'Tesla', alias: '特斯拉', color: '#E75572' },
  NFLX: { name: 'Netflix', alias: '奈飞 网飞', color: '#9353E8' },
}
export type Ticker = keyof typeof companies
export const tickers = Object.keys(companies) as Ticker[]
export const metrics = {
  revenue: '营业收入',
  operating: '营业利润',
  net: '净利润',
  margin: '净利率',
  cash: '经营现金流',
}
export type Metric = keyof typeof metrics
export const metricIds = Object.keys(metrics) as Metric[]
export const years = Array.from({ length: 8 }, (_, i) => 2018 + i)
export type Filing = {
  year: number
  url: string
  section: string
} & Record<Exclude<Metric, 'margin'>, number | null>
export type Asset = { id: Ticker; rows: Filing[] }
export type Evidence = { asset: Asset; year: number; metric: Metric; diff?: boolean }
export type View = {
  ids: Ticker[]
  start: number
  end: number
  metric: Metric
  diff: boolean
  bar: boolean
}
export const defaultView: View = {
  ids: ['GOOGL', 'META', 'AMZN'],
  start: 2018,
  end: 2025,
  metric: 'net',
  diff: false,
  bar: false,
}

export function parseView(search: string): View {
  const params = new URLSearchParams(search)
  const ids = [...new Set((params.get('assets') || '').split(','))].filter((s): s is Ticker =>
    tickers.includes(s as Ticker),
  )
  const start = Number(params.get('from'))
  const end = Number(params.get('to'))
  const metric = params.get('metric') as Metric
  return {
    ...defaultView,
    ...(ids.length && { ids }),
    ...(years.includes(start) && years.includes(end) && start < end && { start, end }),
    ...(metricIds.includes(metric) && { metric }),
    diff: params.get('mode') === 'yoy',
    bar: params.get('chart') === 'bar',
  }
}

export function viewQuery(view: View) {
  return new URLSearchParams({
    assets: view.ids.join(','),
    from: String(view.start),
    to: String(view.end),
    metric: view.metric,
    mode: view.diff ? 'yoy' : 'value',
    chart: view.bar ? 'bar' : 'line',
  }).toString()
}

export async function fetchAsset(id: Ticker, signal: AbortSignal): Promise<Asset> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${id}.json`, { signal })
  if (!response.ok) throw new Error('加载失败')
  const rows: Filing[] = await response.json()
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    new Set(rows.map((r) => r.year)).size !== rows.length ||
    rows.some(
      (r) =>
        !years.includes(r.year) ||
        !/^https:\/\/www\.sec\.gov\/Archives\//.test(r.url) ||
        typeof r.section !== 'string' ||
        metricIds.some((k) => k !== 'margin' && r[k] !== null && !Number.isFinite(r[k])),
    )
  ) {
    throw new Error('财报格式错误')
  }
  return { id, rows }
}

export const filingAt = (asset: Asset, year: number) => asset.rows.find((r) => r.year === year)
export const unit = (metric: Metric, diff = false) =>
  diff ? (metric === 'margin' ? '个百分点' : '%') : metric === 'margin' ? '%' : '亿美元'

// Snapshot amounts are in USD millions. Convert to 100 million USD only at the presentation boundary.
export function amount(row: Filing | undefined, key: Metric): number | null {
  if (!row) return null
  if (key === 'margin') return row.net === null || !row.revenue ? null : (row.net / row.revenue) * 100
  const value = row[key]
  return value === null ? null : value / 100
}

export function valueAt({ asset, year, metric, diff }: Evidence) {
  const now = amount(filingAt(asset, year), metric)
  if (!diff || now === null) return now
  const prev = amount(filingAt(asset, year - 1), metric)
  if (prev === null) return null
  if (metric === 'margin') return now - prev
  return prev === 0 ? null : ((now - prev) / Math.abs(prev)) * 100
}

export function fmt(value: number | null, suffix = '', sign = false) {
  if (value === null) return '—'
  return (
    (sign && value > 0 ? '+' : '') +
    value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
    suffix
  )
}

export function label(e: Evidence) {
  return fmt(valueAt(e), unit(e.metric, e.diff), e.diff)
}

export const inRange = (view: View) => years.filter((y) => y >= view.start && y <= view.end)

export function exportCsv(assets: Asset[], view: View) {
  const lines = [
    [
      '公司',
      '代码',
      '财年',
      ...metricIds.flatMap((m) => [
        metrics[m] + '(' + unit(m) + ')',
        metrics[m] + '同比(' + unit(m, true) + ')',
      ]),
      'SEC 原文',
      '报表位置',
    ],
    ...assets.flatMap((asset) =>
      inRange(view).map((year) => {
        const row = filingAt(asset, year)
        return [
          companies[asset.id].name,
          asset.id,
          year,
          ...metricIds.flatMap((metric) =>
            [false, true].map((diff) => valueAt({ asset, year, metric, diff })?.toFixed(5) ?? ''),
          ),
          row?.url ?? '',
          row?.section ?? '',
        ]
      }),
    ),
  ]
  return (
    '\uFEFF' +
    lines
      .map((line) => line.map((s) => '"' + String(s).replaceAll('"', '""') + '"').join(','))
      .join('\r\n')
  )
}
