import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown, Columns3, Info } from 'lucide-react'
import {
  companies,
  fmt,
  inRange,
  metricIds,
  metrics,
  valueAt,
  type Asset,
  type Evidence,
  type Metric,
  type Ticker,
  type View,
} from '../finance'
import { Mark, Popover } from './Shared'

type Props = {
  assets: Asset[]
  view: View
  highlight: (id?: Ticker) => void
  open: (e: Evidence) => void
  detail: (asset: Asset) => void
  pick: (metric: Metric) => void
  help: () => void
}

function Value({ e, open }: { e: Evidence; open: Props['open'] }) {
  const n = valueAt(e)
  const change = valueAt({ ...e, diff: true })
  const rate = e.metric === 'margin'
  return (
    <button
      className="value"
      onClick={() => open(e)}
      title={companies[e.asset.id].name + ' ' + e.year + ' 年' + metrics[e.metric] + ' · 查看来源'}
    >
      {fmt(n, rate ? '%' : '')}
      <small className={change === null || change === 0 ? '' : change > 0 ? 'positive' : 'negative'}>
        {fmt(change, rate ? ' pp' : '%', true)}
      </small>
    </button>
  )
}

export default function ComparisonTable({ assets, view, open, highlight, detail, pick, help }: Props) {
  const [history, setHistory] = useState(false)
  const [columns, setColumns] = useState(metricIds)
  const [sort, setSort] = useState<{ key: Metric; dir: number }>()
  const [focus, setFocus] = useState<number>()
  const dates = inRange(view).reverse()
  const year = focus && dates.includes(focus) ? focus : view.end
  useEffect(() => setFocus(undefined), [view.start, view.end])
  const sorted = !sort
    ? assets
    : [...assets].sort((a, b) => {
        const left = valueAt({ asset: a, year, metric: sort.key, diff: view.diff })
        const right = valueAt({ asset: b, year, metric: sort.key, diff: view.diff })
        if (left === null || right === null) return Number(left === null) - Number(right === null)
        return (left - right) * sort.dir
      })
  const [compact, setCompact] = useState(() => matchMedia('(max-width:740px)').matches)
  useEffect(() => {
    const mq = matchMedia('(max-width:740px)')
    const update = () => setCompact(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  const visible = metricIds.filter((m) => columns.includes(m) || m === view.metric)
  if (compact) visible.unshift(...visible.splice(visible.indexOf(view.metric), 1))
  return (
    <section className="panel dataPanel">
      <div className="tableHead row">
        <div className="tabs">
          <button aria-pressed={!history} onClick={() => setHistory(false)}>
            公司对比
          </button>
          <button aria-pressed={history} onClick={() => setHistory(true)}>
            历年明细
          </button>
        </div>
        {!history ? (
          <Popover
            className="year"
            title="表格财年"
            trigger={
              <>
                FY {year}
                <ChevronDown size={14} />
              </>
            }
          >
            {(close) =>
              dates.map((y) => (
                <button
                  key={y}
                  onClick={() => {
                    setFocus(y)
                    close()
                  }}
                >
                  FY {y}
                  {y === year && <Check size={15} />}
                </button>
              ))
            }
          </Popover>
        ) : (
          <span className="hint">
            {metrics[view.metric]} · {view.start}–{view.end}
          </span>
        )}
        {!history && (
          <Popover className="icon" title="设置显示列" trigger={<Columns3 />}>
            {() => (
              <>
                {metricIds.map((m) => (
                  <button
                    key={m}
                    disabled={m === view.metric}
                    aria-pressed={visible.includes(m)}
                    onClick={() => {
                      if (sort?.key === m) setSort(undefined)
                      setColumns((c) => (c.includes(m) ? c.filter((k) => k !== m) : [...c, m]))
                    }}
                  >
                    {metrics[m]}
                    {visible.includes(m) && <Check size={15} />}
                  </button>
                ))}
                <button onClick={() => setColumns(metricIds)}>恢复全部</button>
              </>
            )}
          </Popover>
        )}
      </div>
      <div className="scrollTable">
        <table className="financial">
          <thead>
            <tr>
              <th>公司</th>
              {history
                ? dates.map((y) => <th key={y}>FY {y}</th>)
                : visible.map((m) => {
                    const sortedBy = sort?.key === m
                    const Icon = !sortedBy ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown
                    return (
                      <th
                        key={m}
                        className={view.metric === m ? 'selected' : ''}
                        aria-sort={!sortedBy ? 'none' : sort.dir === 1 ? 'ascending' : 'descending'}
                      >
                        <button title={'在图中查看' + metrics[m]} onClick={() => pick(m)}>
                          {metrics[m]}
                        </button>
                        <button
                          aria-label={'按' + metrics[m] + (view.diff ? '同比' : '') + '排序'}
                          className="sort"
                          onClick={() =>
                            setSort(
                              !sortedBy
                                ? { key: m, dir: -1 }
                                : sort.dir === -1
                                  ? { key: m, dir: 1 }
                                  : undefined,
                            )
                          }
                        >
                          <Icon size={13} />
                        </button>
                      </th>
                    )
                  })}
            </tr>
          </thead>
          <tbody>
            {(history ? assets : sorted).map((asset) => (
              <tr
                key={asset.id}
                onMouseEnter={() => highlight(asset.id)}
                onMouseLeave={() => highlight()}
              >
                <th scope="row">
                  <button className="company row" onClick={() => detail(asset)}>
                    <Mark id={asset.id} size={25} />
                    <span>
                      {companies[asset.id].name}
                      <small>{asset.id}</small>
                    </span>
                  </button>
                </th>
                {history
                  ? dates.map((y) => (
                      <td key={y}>
                        <Value e={{ year: y, asset, metric: view.metric }} open={open} />
                      </td>
                    ))
                  : visible.map((metric) => (
                      <td className={view.metric === metric ? 'selected' : ''} key={metric}>
                        <Value e={{ year, asset, metric }} open={open} />
                      </td>
                    ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tableFoot row">
        <button onClick={help} className="row">
          <Info size={14} />
          金额单位为亿美元，下方小字为同比变动
        </button>
        <span>来源 · SEC 10-K</span>
      </div>
    </section>
  )
}
