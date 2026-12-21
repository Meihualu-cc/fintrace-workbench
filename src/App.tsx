import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartColumn,
  ChartLine,
  Check,
  ChevronDown,
  CircleHelp,
  Download,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react'
import {
  companies,
  defaultView,
  exportCsv,
  metricIds,
  metrics,
  parseView,
  tickers,
  unit,
  viewQuery,
  years,
  type Asset,
  type Evidence,
  type Ticker,
  type View,
} from './finance'
import { useFilings } from './useFilings'
import { Mark, Modal, Popover } from './components/Shared'
import { Company, Explorer } from './components/Explorer'
import ComparisonTable from './components/ComparisonTable'
import Source from './components/Source'
import Assistant from './components/Assistant'

const Chart = lazy(() => import('./components/Chart'))
type Panel = 'search' | 'library' | 'add' | 'help' | 'saved'
const storage = 'fintrace.views.v1'
function savedViews(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storage) ?? '[]')
    if (Array.isArray(saved)) return saved.filter((s) => typeof s === 'string')
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
  return []
}

function Range({ view, apply }: { view: View; apply: (start: number, end: number) => void }) {
  const [start, setStart] = useState(view.start)
  const [end, setEnd] = useState(view.end)
  return (
    <div className="range">
      <h3>财年范围</h3>
      <div className="row">
        <select aria-label="开始年份" value={start} onChange={(e) => setStart(+e.target.value)}>
          {years.map((y) => (
            <option key={y} disabled={y >= end}>
              {y}
            </option>
          ))}
        </select>
        至
        <select aria-label="结束年份" value={end} onChange={(e) => setEnd(+e.target.value)}>
          {years.map((y) => (
            <option key={y} disabled={y <= start}>
              {y}
            </option>
          ))}
        </select>
      </div>
      <div className="row">
        {[3, 5, 8].map((n) => (
          <button key={n} onClick={() => apply(2026 - n, 2025)}>
            {n === 8 ? '全部' : '近 ' + n + ' 年'}
          </button>
        ))}
      </div>
      <button className="btn primary" onClick={() => apply(start, end)}>
        应用范围
      </button>
    </div>
  )
}

export default function App() {
  const [view, setView] = useState(() => parseView(location.search))
  const [panel, setPanel] = useState<Panel>()
  const [asset, setAsset] = useState<Asset>()
  const [evidence, show] = useState<Evidence>()
  const [highlight, setHighlight] = useState<Ticker>()
  const [full, setFull] = useState(false)
  const [assistant, setAssistant] = useState(false)
  const [saved, setSaved] = useState(savedViews)
  const [toast, setToast] = useState('')
  const timer = useRef<number>(undefined)
  const { assets, simulateFailure, failed, loading, all, load } = useFilings(view.ids)
  const key = viewQuery(view)
  const starred = saved.includes(key)
  const close = () => setPanel(undefined)
  const change = (next: Partial<View>) => setView((old) => ({ ...old, ...next }))
  function notify(text: string) {
    clearTimeout(timer.current)
    setToast(text)
    timer.current = window.setTimeout(() => setToast(''), 2400)
  }
  useEffect(() => {
    history.replaceState(null, '', location.pathname + '?' + key)
  }, [key])
  useEffect(() => {
    const shortcuts = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        setFull(false)
        setAssistant(false)
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPanel('search')
      }
    }
    window.addEventListener('keydown', shortcuts)
    return () => {
      window.removeEventListener('keydown', shortcuts)
      clearTimeout(timer.current)
    }
  }, [])
  function favorite(query: string) {
    const remove = saved.includes(query)
    const next = remove ? saved.filter((s) => s !== query) : [query, ...saved]
    setSaved(next)
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      notify(remove ? '已取消收藏' : '已收藏当前视图')
    } catch {
      notify('浏览器存储不可用，本次改动仅在当前页面有效')
    }
  }
  function download() {
    const link = document.createElement('a')
    const url = URL.createObjectURL(
      new Blob([exportCsv(assets, view)], { type: 'text/csv;charset=utf-8' }),
    )
    link.href = url
    link.download = `FinTrace_${assets.map((a) => a.id).join('_')}_${view.start}-${view.end}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const { metric, diff, bar, ids, start, end } = view
  const chart = (
    <div className="chartContent">
      <div className="row chartHead" data-unit={unit(metric, diff)}>
        <Popover
          align="left"
          title="选择图表指标"
          className="metric"
          trigger={
            <>
              {metrics[metric]}
              <ChevronDown size={18} />
            </>
          }
        >
          {(hide) =>
            metricIds.map((m) => (
              <button
                key={m}
                onClick={() => {
                  change({ metric: m })
                  hide()
                }}
              >
                {metrics[m]}
                {m === metric && <Check size={14} />}
              </button>
            ))
          }
        </Popover>
        <span className="unit">单位 · {unit(metric, diff)}</span>
        <div className="seg">
          <button aria-pressed={!diff} onClick={() => change({ diff: false })}>
            数值
          </button>
          <button aria-pressed={diff} onClick={() => change({ diff: true })}>
            同比
          </button>
        </div>
        <div className="seg types">
          <button aria-pressed={!bar} aria-label="折线图" onClick={() => change({ bar: false })}>
            <ChartLine size={17} />
          </button>
          <button aria-pressed={bar} aria-label="柱状图" onClick={() => change({ bar: true })}>
            <ChartColumn size={17} />
          </button>
        </div>
        <button
          className="icon expand"
          aria-label={full ? '退出全屏' : '放大图表'}
          onClick={() => setFull(!full)}
        >
          {full ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      <div className="row legend">
        {assets.map(({ id }) => (
          <button
            key={id}
            onMouseEnter={() => setHighlight(id)}
            onMouseLeave={() => setHighlight(undefined)}
            onFocus={() => setHighlight(id)}
            onBlur={() => setHighlight(undefined)}
            onClick={() => setAsset(assets.find((a) => a.id === id))}
          >
            <i style={{ color: companies[id].color }} />
            {companies[id].name}
          </button>
        ))}
      </div>
      <Suspense fallback={<div className="chart skeleton" />}>
        <Chart assets={assets} view={view} onEvidence={show} highlight={highlight} />
      </Suspense>
    </div>
  )
  return (
    <>
      <header>
        <div className="wrap row">
          <button className="brand row" title="恢复默认工作台" onClick={() => setView(defaultView)}>
            <img src="./fintrace.svg" alt="" />
            FinTrace
          </button>
          <nav className="row">
            <button
              className="active"
              onClick={() => {
                close()
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              <LayoutDashboard />
              研究工作台
            </button>
            <button onClick={() => setPanel('library')}>
              <BookOpen />
              财报库
            </button>
            <button onClick={() => setPanel('saved')}>
              <Star />
              我的收藏
            </button>
          </nav>
          <button
            className="mobile aiToggle"
            disabled={!assets.length}
            onClick={() => setAssistant(true)}
          >
            <Sparkles size={15} />
            AI 助手
          </button>
          <button className="search row" aria-label="搜索公司" onClick={() => setPanel('search')}>
            <Search size={16} />
            <span>搜索公司或代码</span>
            <kbd>⌘ K</kbd>
          </button>
          <button className="icon help" aria-label="使用帮助" onClick={() => setPanel('help')}>
            <CircleHelp size={20} />
          </button>
          <span className="avatar" title="本地演示工作区">
            CC
          </span>
        </div>
      </header>
      <main className="wrap">
        <div className="row tools">
          <div className="row pageTitle">
            <h1>财务对比分析</h1>
            <button
              className="icon"
              title={starred ? '取消收藏' : '收藏当前视图'}
              aria-label="收藏当前视图"
              aria-pressed={starred}
              onClick={() => favorite(key)}
            >
              <Star
                size={21}
                fill={starred ? '#FFB535' : 'none'}
                color={starred ? '#F4A00B' : 'currentColor'}
              />
            </button>
          </div>
          <div className="row chips">
            {ids.map((id) => (
              <div key={id} className="chip row">
                <button
                  className="row"
                  onClick={() => setAsset(assets.find((a) => a.id === id))}
                  disabled={!assets.some((a) => a.id === id)}
                >
                  <Mark id={id} />
                  {companies[id].name}
                </button>
                {ids.length > 1 && (
                  <button
                    className="remove"
                    aria-label={'移除 ' + companies[id].name}
                    onClick={() => change({ ids: ids.filter((s) => s !== id) })}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
            {ids.length < tickers.length && (
              <button className="add row" onClick={() => setPanel('add')}>
                <Plus size={16} />
                添加公司
              </button>
            )}
          </div>
          <div className="row toolEnd">
            <Popover
              title="选择时间范围"
              trigger={
                <>
                  <CalendarDays size={16} />
                  {start} – {end}
                  <ChevronDown size={14} />
                </>
              }
            >
              {(hide) => (
                <Range
                  view={view}
                  apply={(start, end) => {
                    change({ start, end })
                    hide()
                  }}
                />
              )}
            </Popover>
            <button
              className="btn primary"
              aria-label="导出数据"
              onClick={download}
              disabled={!assets.length || loading}
            >
              <Download size={16} />
              <span>导出数据</span>
            </button>
          </div>
        </div>
        {failed.length > 0 && (
          <div className="statusBox row" role="alert">
            {failed.join('、')} 加载失败，仅展示已加载的数据。
            <button className="row textBtn" onClick={() => failed.forEach(load)}>
              <RotateCw size={15} />
              重试
            </button>
          </div>
        )}
        {loading && !assets.length ? (
          <div role="status" className="skeleton empty">
            正在加载年报…
          </div>
        ) : !assets.length ? (
          <div className="panel empty">暂无可用数据，请重试或添加其他公司。</div>
        ) : (
          <div className="layout">
            <div className="leftCol">
              <section className="panel chartPanel">{!full && chart}</section>
              <ComparisonTable
                assets={assets}
                view={view}
                highlight={setHighlight}
                open={show}
                detail={setAsset}
                pick={(metric) => change({ metric })}
                help={() => setPanel('help')}
              />
            </div>
            <div className={'aiWrap' + (assistant ? ' visible' : '')}>
              <Assistant
                loading={loading}
                assets={assets}
                view={view}
                open={show}
                notify={notify}
                close={() => setAssistant(false)}
              />
            </div>
          </div>
        )}
      </main>

      {full && (
        <Modal title="趋势对比" kind="wide" onClose={() => setFull(false)}>
          {chart}
        </Modal>
      )}
      {(panel === 'add' || panel === 'library' || panel === 'search') && (
        <Explorer
          kind={panel}
          view={view}
          all={all}
          close={close}
          pick={(id) => {
            change({ ids: [...ids, id] })
            close()
          }}
          open={setAsset}
        />
      )}
      {panel === 'help' && (
        <Modal title="使用帮助与指标口径" onClose={close}>
          <h3>从数字查回原表</h3>
          <p>
            选择公司与财年范围，点击表头切换图表指标。点击数据点、表格数字或回答中的引用编号，可查看报表行、页码、换算和
            SEC 原文。
          </p>
          <h3>数据范围</h3>
          <p>
            2018–2025 财年 SEC 10-K
            历史快照。金额以亿美元显示，净利率为合并净利润除以营业收入。同比按本年与上年之差除以上年绝对值，净利率变动用百分点（pp）。缺失或不可计算时显示“—”，零值保留。
          </p>
          <h3>工作空间</h3>
          <p>
            收藏保存在本机浏览器，复制地址栏链接即可分享筛选条件。导出包含所选公司与时间内的全部指标及其来源。
          </p>
          <h3>研究助手</h3>
          <p>
            默认用本地规则排序并生成摘要。输入框下方可切换到本机 Ollama，需已安装
            qwen3:4b。生成内容请核对原文。
          </p>
          <h3>异常演示</h3>
          <p>
            临时让最后一家公司加载失败，观察其余数据是否可用。点击提示中的重试即可恢复。问答中断演示可从输入框下方的模式菜单开启。
          </p>
          <button
            className="btn"
            disabled={loading || failed.length > 0}
            onClick={() => {
              simulateFailure(ids[ids.length - 1])
              close()
            }}
          >
            模拟 {ids[ids.length - 1]} 加载失败
          </button>
        </Modal>
      )}
      {panel === 'saved' && (
        <Modal title="我的收藏" onClose={close}>
          {!saved.length && <div className="empty">点击标题旁的星标，保存当前公司和筛选条件。</div>}
          {saved.map((s) => {
            const v = parseView(s)
            return (
              <div className="row" key={s}>
                <button
                  className="listItem"
                  onClick={() => {
                    setView(v)
                    close()
                  }}
                >
                  <span>
                    {v.ids.map((id) => companies[id].name).join(' / ')}
                    <small>
                      {v.start}–{v.end} · {metrics[v.metric]}
                      {v.diff ? '同比' : ''} · {v.bar ? '柱状图' : '折线图'}
                    </small>
                  </span>
                  <ArrowUpRight size={16} />
                </button>
                <button className="icon" aria-label="取消收藏" onClick={() => favorite(s)}>
                  <Star size={18} color="#F1A420" fill="#FFB535" />
                </button>
              </div>
            )
          })}
        </Modal>
      )}
      {asset && <Company asset={asset} view={view} close={() => setAsset(undefined)} open={show} />}
      {evidence && <Source e={evidence} onClose={() => show(undefined)} />}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  )
}
