import { useState } from 'react'
import { ArrowUpRight, Check, ChevronRight, ExternalLink, Plus, Search } from 'lucide-react'
import {
  companies,
  fmt,
  inRange,
  metricIds,
  metrics,
  tickers,
  valueAt,
  type Asset,
  type Evidence,
  type Ticker,
  type View,
} from '../finance'
import { Mark, Modal } from './Shared'

export function Explorer({
  kind,
  view,
  all,
  pick,
  close,
  open,
}: {
  kind: 'search' | 'library' | 'add'
  view: View
  all: Asset[]
  pick: (id: Ticker) => void
  close: () => void
  open: (a: Asset) => void
}) {
  const [filter, setFilter] = useState('')
  const library = kind === 'library'
  const choices = tickers.filter((id) => {
    const c = companies[id]
    return (id + ' ' + c.name + ' ' + c.alias).toLowerCase().includes(filter.toLowerCase().trim())
  })
  return (
    <Modal title={library ? '财报库' : kind === 'add' ? '添加公司' : '搜索公司'} onClose={close}>
      <label className="filter row">
        <Search size={17} />
        <input
          autoFocus
          placeholder="输入公司名称或股票代码"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </label>
      {!choices.length && <div className="empty">未找到公司，试试“谷歌”或“TSLA”</div>}
      {choices.map((id) => {
        const asset = all.find((a) => a.id === id)
        const selected = view.ids.includes(id)
        return (
          <div key={id}>
            <button
              className="listItem"
              disabled={(!asset && library) || (selected && !asset)}
              onClick={() => {
                if ((library || selected) && asset) open(asset)
                else pick(id)
              }}
            >
              <Mark id={id} size={26} />
              <span>
                {companies[id].name}
                <small>
                  {id} · {companies[id].alias.split(' ')[0]}
                </small>
              </span>
              {library ? (
                asset ? (
                  <ChevronRight />
                ) : (
                  '暂不可用'
                )
              ) : selected ? (
                <>
                  <Check size={16} />
                  已加入
                </>
              ) : (
                <>
                  <Plus size={16} />
                  加入对比
                </>
              )}
            </button>
            {library && asset && (
              <div className="reports row">
                {[...new Map(asset.rows.map((r) => [r.url, r.section.match(/\d{4}/)?.[0]])).entries()]
                  .reverse()
                  .map(([url, name]) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer">
                      {name} 10-K <ExternalLink size={12} />
                    </a>
                  ))}
              </div>
            )}
          </div>
        )
      })}
      {library && <p>每份 10-K 包含多个财年的对照列。点击公司查看各年数据，或直接打开 SEC 年报。</p>}
    </Modal>
  )
}

export function Company({
  asset,
  view,
  close,
  open,
}: {
  asset: Asset
  view: View
  close: () => void
  open: (e: Evidence) => void
}) {
  const [metric, setMetric] = useState(view.metric)
  return (
    <Modal title={companies[asset.id].name + ' · ' + asset.id} kind="drawer" onClose={close}>
      <div className="pills row">
        {metricIds.map((m) => (
          <button aria-pressed={metric === m} key={m} onClick={() => setMetric(m)}>
            {metrics[m]}
          </button>
        ))}
      </div>
      <p>
        {metrics[metric]} · {metric === 'margin' ? '%' : '亿美元'}　点击任意财年核对原表
      </p>
      {inRange(view)
        .reverse()
        .map((year) => {
          const e = { asset, year, metric }
          return (
            <button className="listItem" key={year} onClick={() => open(e)}>
              <span>FY {year}</span>
              {fmt(valueAt(e), metric === 'margin' ? '%' : '')} <ArrowUpRight size={16} />
            </button>
          )
        })}
    </Modal>
  )
}
