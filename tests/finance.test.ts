import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  amount,
  defaultView,
  exportCsv,
  filingAt,
  label,
  parseView,
  valueAt,
  viewQuery,
  type Asset,
  type Filing,
  type Ticker,
  type View,
} from '../src/finance'
import { evidenceTable, localAnswer, type Brief } from '../src/research'

function load(id: Ticker): Asset {
  const url = new URL('../public/data/' + id + '.json', import.meta.url)
  return { id, rows: JSON.parse(readFileSync(url, 'utf8')) }
}

const assets = defaultView.ids.map(load)
const netflix = load('NFLX')

// 通过可控的两年样本区分零、空值和负基期。
function sample(previous: Partial<Filing>, current: Partial<Filing>): Asset {
  const base = { revenue: 1000, operating: 120, net: 100, cash: 140, url: '', section: '' }
  return {
    id: 'META',
    rows: [
      { ...base, year: 2024, ...previous },
      { ...base, year: 2025, ...current },
    ],
  }
}

describe('财务口径', () => {
  it('百万美元换算为亿美元，计算时保留千美元精度，展示时再舍入', () => {
    const e = { asset: netflix, year: 2018, metric: 'cash' } as const
    expect(valueAt(e)).toBeCloseTo(-26.80479, 8)
    expect(label(e)).toBe('-26.80亿美元')
    expect(valueAt({ ...e, diff: true })).toBeNull()
  })

  it('实际零值可参与计算，零分母、空值和缺少年份返回空', () => {
    const asset = sample({ net: 0 }, { net: null, revenue: 0 })
    const e = { asset, year: 2024, metric: 'net' } as const
    expect(label(e)).toBe('0.00亿美元')
    expect(valueAt({ ...e, metric: 'margin' })).toBe(0)
    expect(valueAt({ ...e, year: 2025 })).toBeNull()
    expect(valueAt({ ...e, year: 2023 })).toBeNull()
    expect(amount({ ...asset.rows[1], net: 100 }, 'margin')).toBeNull()
    expect(valueAt({ ...e, asset: sample({ net: 0 }, {}), year: 2025, diff: true })).toBeNull()
  })

  it.each([
    [50, 150],
    [-150, -50],
    [0, 100],
  ])('亏损 100 后净利润为 %i，按上年绝对值计算同比 %i%%', (net, expected) => {
    const asset = sample({ net: -100 }, { net })
    expect(valueAt({ asset, year: 2025, metric: 'net', diff: true })).toBe(expected)
  })

  it('净利率从 10% 到 15%，同比增加 5 个百分点', () => {
    const e = { asset: sample({}, { revenue: 2000, net: 300 }), year: 2025, metric: 'margin' } as const
    expect(label(e)).toBe('15.00%')
    expect(label({ ...e, diff: true })).toBe('+5.00个百分点')
  })
})

describe('视图与 CSV 导出', () => {
  it('可从分享链接还原资产顺序、时间范围、指标和图表模式', () => {
    const view: View = {
      ids: ['NFLX', 'META'],
      start: 2020,
      end: 2023,
      metric: 'margin',
      diff: true,
      bar: true,
    }
    expect(parseView('?' + viewQuery(view))).toEqual(view)
  })

  it('剔除未知资产和重复项，非法参数回退到默认值', () => {
    const view = parseView(
      '?assets=TSLA,XYZ,TSLA,META&metric=constructor&mode=1&chart=pie&from=2024&to=2020',
    )
    expect(view).toEqual({ ...defaultView, ids: ['TSLA', 'META'] })
    expect(parseView('?assets=XYZ&from=2017&to=2022')).toEqual(defaultView)
  })

  it('CSV 仅导出所选年份，保留精度、来源和首年空同比', () => {
    const csv = exportCsv([netflix], { ...defaultView, ids: ['NFLX'], end: 2019 })
    const lines = csv.split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toMatch(/^\uFEFF"公司","代码","财年"/)
    expect(lines[0]).toContain('"净利率同比(个百分点)"')
    expect(lines[1]).toContain('"Netflix","NFLX","2018","157.94341",""')
    expect(lines[1]).toContain(
      '"-26.80479","","' + netflix.rows[0].url + '","' + netflix.rows[0].section + '"',
    )
    expect(lines[2]).toContain('"2019","201.56447"')
  })

  it('数值缺失导出空字段，报表位置中的双引号按 CSV 规则转义', () => {
    const asset = sample({}, { revenue: null, section: 'Income, "2025"' })
    const csv = exportCsv([asset], { ...defaultView, ids: ['META'], start: 2024 })
    expect(csv).toContain('"2025","","",')
    expect(csv).toContain('"Income, ""2025"""')
  })
})

function checkCitations({ text, refs }: Brief) {
  const citations = Array.from(text.matchAll(/\[(\d+)\]/g), (match) => Number(match[1]))
  expect(citations).toEqual(refs.map((_, index) => index + 1))
  for (const e of refs) {
    expect(valueAt(e)).not.toBeNull()
    expect(filingAt(e.asset, e.year)?.url).toMatch(/^https:\/\/www\.sec\.gov\/Archives\//)
    expect(text).toContain(label(e))
  }
}

describe('研究问答的引用', () => {
  it('营收增速按同比排序，每条回答指向对应公司和年份', () => {
    const answer = localAnswer('2025 年谁的营收增速最快？', assets, defaultView)
    expect(answer.refs.map((e) => e.asset.id)).toEqual(['META', 'GOOGL', 'AMZN'])
    expect(answer.refs[0]).toMatchObject({ year: 2025, metric: 'revenue', diff: true })
    checkCitations(answer)
  })

  it('净利率提升最多按百分点排序，2021 年 Meta 净利率最高但 Alphabet 提升最多', () => {
    const view: View = { ...defaultView, metric: 'margin', end: 2021 }
    const answer = localAnswer('谁的净利率提升最多？', assets, view)
    expect(answer.refs[0]).toMatchObject({
      asset: { id: 'GOOGL' },
      year: 2021,
      metric: 'margin',
      diff: true,
    })
    expect(answer.text).toContain('个百分点')
    checkCitations(answer)
  })

  it('按公司别名与指定年份过滤趋势，并保持引用顺序', () => {
    const answer = localAnswer('亚马逊 2022 到 2024 年的净利润趋势', assets, defaultView)
    expect(answer.refs.map((e) => [e.asset.id, e.year])).toEqual([
      ['AMZN', 2022],
      ['AMZN', 2023],
      ['AMZN', 2024],
    ])
    expect(answer.text).toContain('-27.22亿美元')
    checkCitations(answer)
  })

  it.each(['Tesla 的营收', '2017 年净利润', '为什么营收增长？'])(
    '超出上下文的问题不生成引用：%s',
    (question) => {
      expect(localAnswer(question, assets, defaultView).refs).toEqual([])
    },
  )

  it('模型上下文中每个编号可回查原始记录，范围外年份不产生引用', () => {
    const table = evidenceTable(assets, { ...defaultView, start: 2024 })
    expect(table.refs).toHaveLength(3 * 2 * 5)
    expect(table.refs.every((e) => e.year >= 2024)).toBe(true)
    checkCitations(table)
  })
})
