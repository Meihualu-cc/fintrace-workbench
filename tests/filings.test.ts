import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Filing, Ticker } from '../src/finance'

const cik: Record<Ticker, string> = {
  GOOGL: '1652044',
  META: '1326801',
  AMZN: '1018724',
  TSLA: '1318605',
  NFLX: '1065280',
}

function snapshot(ticker: Ticker): Filing[] {
  const file = new URL('../public/data/' + ticker + '.json', import.meta.url)
  return JSON.parse(readFileSync(file, 'utf8'))
}

describe.each(Object.keys(cik) as Ticker[])('%s 财报快照', (ticker) => {
  const rows = snapshot(ticker)

  it('按财年升序完整覆盖 2018–2025，每年一条', () => {
    expect(rows.map((row) => row.year)).toEqual([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025])
  })

  it('引用对应公司的 SEC 年报，标明报告年度和两张表的页码', () => {
    for (const row of rows) {
      const source = new URL(row.url)
      expect(source.origin).toBe('https://www.sec.gov')
      const path = source.pathname.match(/^\/Archives\/edgar\/data\/(\d+)\/\d{18}\/([\w-]+)\.htm$/)
      expect(path?.[1]).toBe(cik[ticker])
      const report = row.section.match(/^(?:FY)?(\d{4}) Form 10-K/)
      expect(report).not.toBeNull()
      const year = Number(report?.[1])
      expect(path?.[2]).toContain(String(year))
      expect(year - row.year).toBeGreaterThanOrEqual(0)
      expect(year - row.year).toBeLessThanOrEqual(2)
      expect(row.section).toMatch(/Statements of (?:Income|Operations) \(p\. [1-9]\d*\)/)
      expect(row.section).toMatch(/Cash Flows \(p\. [1-9]\d*\)/)
    }
  })

  it('四项金额均有值，保留原表的计量精度', () => {
    // 统一到百万美元后，Netflix 的千美元精度对应三位小数。
    const decimals = ticker === 'NFLX' ? 3 : 0
    for (const row of rows) {
      for (const key of ['revenue', 'operating', 'net', 'cash'] as const) {
        const value = row[key]
        const field = [ticker, row.year, key].join(' ')
        expect(Number.isFinite(value), field).toBe(true)
        expect(value, field).toBe(Number(value?.toFixed(decimals)))
      }
    }
  })
})

it('保留亏损、千美元换算以及含非控股权益的合并净利润', () => {
  expect(snapshot('AMZN')).toContainEqual(expect.objectContaining({ year: 2022, net: -2722 }))
  expect(snapshot('NFLX')).toContainEqual(expect.objectContaining({ year: 2018, cash: -2680.479 }))
  expect(snapshot('TSLA')).toContainEqual(expect.objectContaining({ year: 2020, net: 862 }))
})

it('按财年而非原表列序取数，Alphabet 和 Meta 的列序相反', () => {
  expect(snapshot('GOOGL')).toContainEqual(expect.objectContaining({ year: 2025, revenue: 402836 }))
  expect(snapshot('META')).toContainEqual(expect.objectContaining({ year: 2025, operating: 83276 }))
})
