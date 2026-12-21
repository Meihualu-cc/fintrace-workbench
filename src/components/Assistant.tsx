import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  Copy,
  History,
  Plus,
  RotateCw,
  Sparkles,
  Square,
  X,
} from 'lucide-react'
import { metrics, type View, type Evidence, type Asset } from '../finance'
import { comparison, evidenceTable, localAnswer, typeAnswer, type Brief } from '../research'
import { ollamaStream } from '../ollama'
import { Modal, Popover } from './Shared'

type Mode = '本地演示' | 'Ollama'
type Context = { assets: Asset[]; view: View }
type Message = Context &
  Brief & {
    question: string
    mode: Mode
    status: 'writing' | 'stopped' | 'error' | 'done'
    error?: string
  }

function Answer({ text, refs, open }: Brief & { open: (e: Evidence) => void }) {
  return (
    <div className="answer">
      {text.split(/(\[\d+\]|\*\*[^*]+\*\*)/g).map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**'))
          return <strong key={i}>{part.slice(2, -2)}</strong>
        const n = /^\[(\d+)\]$/.exec(part)?.[1]
        if (!n) return part
        const ref = refs[Number(n) - 1]
        return ref ? (
          <button
            key={i}
            className="cite"
            title={ref.asset.id + ' · ' + ref.year + ' 年 · ' + metrics[ref.metric]}
            aria-label={'查看引用 ' + n}
            onClick={() => open(ref)}
          >
            {n}
          </button>
        ) : (
          '〔引用无效〕'
        )
      })}
    </div>
  )
}

function Waves() {
  return (
    <svg className="waves" viewBox="0 0 360 115" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="silk">
          <stop stopColor="#c3d4ff" stopOpacity="0" />
          <stop offset=".52" stopColor="#7aa3ff" />
          <stop offset="1" stopColor="#9a76ff" />
        </linearGradient>
      </defs>
      {Array.from({ length: 31 }, (_, i) => (
        <path
          key={i}
          d={`M 10 ${70 + i} C 150 ${115 - i * 2.3}, 180 ${5 + i * 3.4}, 260 ${46 + i * 1.2} S 350 ${38 - i * 1.3}, 400 ${-14 + i * 0.6}`}
          stroke="url(#silk)"
          opacity={0.24 + i * 0.009}
          strokeWidth=".7"
          fill="none"
        />
      ))}
    </svg>
  )
}

export default function Assistant({
  loading,
  assets,
  view,
  open,
  close,
  notify,
}: Context & {
  loading: boolean
  open: (e: Evidence) => void
  close: () => void
  notify: (s: string) => void
}) {
  const [mode, setMode] = useState<Mode>('本地演示')
  const [interrupt, setInterrupt] = useState(false)
  const [draft, setDraft] = useState('')
  const [past, setPast] = useState<Message[]>([])
  const [history, setHistory] = useState(false)
  const [active, setActive] = useState<Message>()
  const stream = useRef<AbortController | null>(null)
  const feed = useRef<HTMLDivElement>(null)
  const writing = active?.status === 'writing'
  // Keep existing evidence snapshots usable while waiting for all selected requests to settle.
  const auto = loading ? { text: '', refs: [] } : comparison(assets, view.metric, view.end, view.diff)
  const current = active ?? auto
  const contextChanged =
    active &&
    (active.view.start !== view.start ||
      active.view.end !== view.end ||
      active.view.metric !== view.metric ||
      active.assets.map((a) => a.id).join() !== assets.map((a) => a.id).join())
  const suggestions = [
    `谁的${metrics[view.metric]}${view.metric === 'margin' ? '提升最多' : '增速最快'}？`,
    view.metric === 'cash' ? '对比各公司的净利率' : '对比各公司的经营现金流',
    `${assets[0]?.id} 的${metrics[view.metric]}趋势如何？`,
  ]
  useEffect(
    () => () => {
      stream.current?.abort()
    },
    [],
  )
  useEffect(() => {
    if (feed.current && writing) feed.current.scrollTop = feed.current.scrollHeight
  }, [writing, current.text])
  function stop() {
    stream.current?.abort()
    stream.current = null
    setActive((m) => (m?.status === 'writing' ? { ...m, status: 'stopped' } : m))
  }
  function archive() {
    if (active)
      setPast((p) =>
        [{ ...active, status: writing ? ('stopped' as const) : active.status }, ...p].slice(0, 20),
      )
    stop()
  }
  function reset() {
    archive()
    setActive(undefined)
    setDraft('')
    feed.current?.scrollTo({ top: 0 })
  }
  async function send(q: string, retry?: Message) {
    const question = q.trim()
    if (!question || !assets.length || ((writing || loading) && !retry)) return
    if (!retry) archive()
    const snapshot = retry ?? { mode, view, assets }
    const isLocal = snapshot.mode === '本地演示'
    const brief = isLocal
      ? localAnswer(question, snapshot.assets, snapshot.view)
      : evidenceTable(snapshot.assets, snapshot.view)
    const next: Message = {
      ...snapshot,
      question,
      refs: brief.refs,
      text: '',
      status: 'writing',
      error: undefined,
    }
    setActive(next)
    setDraft('')
    const simulate = isLocal && interrupt
    if (simulate) setInterrupt(false)
    const controller = new AbortController()
    stream.current = controller
    const { signal } = controller
    try {
      const chunks = isLocal
        ? typeAnswer(brief.text, signal)
        : ollamaStream({ question, context: brief.text, signal })
      let text = ''
      for await (const token of chunks) {
        if (signal.aborted) return
        text += token
        setActive({ ...next, text })
        if (simulate && text.length >= Math.min(34, brief.text.length / 2))
          throw new Error('模拟连接中断，点击重新生成可继续验证。')
      }
      if (!signal.aborted) setActive({ ...next, text, status: 'done' })
    } catch (error) {
      if (!signal.aborted)
        setActive(
          (m) =>
            m && { ...m, status: 'error', error: error instanceof Error ? error.message : '回答中断' },
        )
    } finally {
      if (stream.current === controller) stream.current = null
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        current.text.replaceAll('**', '') +
          '\n' +
          current.refs
            .flatMap(({ asset, year }, i) =>
              current.text.includes('[' + (i + 1) + ']')
                ? [`[${i + 1}] ${asset.id} FY${year} ${asset.rows.find((r) => r.year === year)?.url}`]
                : [],
            )
            .join('\n'),
      )
      notify('已复制回答与引用链接')
    } catch {
      notify('无法访问剪贴板，请手动复制')
    }
  }
  return (
    <aside className="assistant panel" aria-label="AI 研究助手">
      <Waves />
      <div className="aiHead row">
        <h2 className="row">
          <Sparkles size={21} color="#5762FA" fill="#6975FF" />
          AI 研究助手
        </h2>
        <button className="icon" title="历史问答" aria-label="历史问答" onClick={() => setHistory(true)}>
          <History />
        </button>
        <button className="icon" title="新对话" aria-label="新对话" onClick={reset}>
          <Plus size={21} />
        </button>
        <button className="icon mobile" aria-label="关闭助手" onClick={close}>
          <X />
        </button>
      </div>
      <div className="feed" ref={feed}>
        {active ? (
          <>
            <div className="question">{active.question}</div>
            <div className="scope">
              {active.mode} · {active.assets.map((a) => a.id).join(' / ')} · {active.view.start}–
              {active.view.end}
            </div>
            {contextChanged && (
              <button className="textBtn" onClick={reset}>
                已保留提问时的范围，返回当前摘要 ↗
              </button>
            )}
          </>
        ) : loading ? (
          <div role="status" className="scope">
            正在加载所选公司财报，完成后即可提问…
          </div>
        ) : (
          <h3>
            {view.end} 年{metrics[view.metric]}
            {view.diff ? '同比' : ''}
            {assets.length > 1 ? '对比' : '概览'}
          </h3>
        )}
        <Answer {...current} open={open} />
        <div role="status" className="scope">
          {writing && <span className="thinking">正在生成…</span>}
          {active?.status === 'stopped' && '已停止生成'}
          {active?.error && <span className="errorText">{active.error}</span>}
        </div>
        {!writing && (active || !loading) && (
          <div className="row answerTools">
            <span>{active ? '引用按提问时的数据保留' : `基于 ${assets.length} 份财报 · 自动摘要`}</span>
            {active && (
              <button
                className="icon"
                title="重新生成"
                aria-label="重新生成"
                onClick={() => send(active.question, active)}
              >
                <RotateCw />
              </button>
            )}
            {current.text && (
              <button className="icon" title="复制回答" aria-label="复制回答" onClick={copy}>
                <Copy />
              </button>
            )}
          </div>
        )}
        {!writing && !loading && (
          <div className="prompts">
            <div>你可以继续问</div>
            {suggestions.map((s) => (
              <button key={s} onClick={() => send(s)}>
                {s}
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
        )}
      </div>
      <form
        className="compose"
        onSubmit={(e) => {
          e.preventDefault()
          void send(draft)
        }}
      >
        <textarea
          aria-label="输入研究问题"
          placeholder="基于当前数据提问…"
          rows={2}
          maxLength={600}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void send(draft)
            }
          }}
        />
        <div className="row">
          <Popover
            className="mode"
            align="left"
            title="选择回答模式"
            trigger={
              <>
                <Bot size={16} />
                {interrupt && mode === '本地演示' ? '下次模拟中断' : mode}
                <ChevronDown size={13} />
              </>
            }
          >
            {(closeMenu) => (
              <>
                {(['本地演示', 'Ollama'] as const).map((m) => (
                  <button
                    key={m}
                    disabled={writing}
                    onClick={() => {
                      setMode(m)
                      closeMenu()
                    }}
                    type="button"
                  >
                    {m} {mode === m && <Check size={14} />}
                  </button>
                ))}
                {mode === '本地演示' && (
                  <button
                    type="button"
                    disabled={writing}
                    onClick={() => {
                      setInterrupt(!interrupt)
                      closeMenu()
                    }}
                  >
                    {interrupt ? '取消中断演示' : '模拟下次回答中断'}
                  </button>
                )}
                <p>演示模式按规则计算。Ollama 将问题和当前财报数据发送到本机 qwen3:4b。</p>
              </>
            )}
          </Popover>
          {writing ? (
            <button type="button" className="submit" aria-label="停止生成" onClick={stop}>
              <Square size={13} fill="white" />
            </button>
          ) : (
            <button
              type="submit"
              className="submit"
              aria-label="发送"
              disabled={loading || !draft.trim()}
            >
              <ArrowUp size={19} />
            </button>
          )}
        </div>
      </form>
      {history && (
        <Modal title="历史问答" onClose={() => setHistory(false)}>
          <p>此页面内保留最近的提问，刷新后清空。</p>
          {!active && !past.length && <div className="empty">还没有提问记录</div>}
          {[...(active ? [active] : []), ...past].map((m, i) => (
            <button
              className="listItem"
              key={i}
              onClick={() => {
                if (active !== m) {
                  archive()
                  setPast((p) => p.filter((item) => item !== m))
                  setActive(m)
                  setMode(m.mode)
                }
                setHistory(false)
              }}
            >
              <span>
                {m.question}
                <small>
                  {m.assets.map((a) => a.id).join(' / ')} · {m.view.start}–{m.view.end}
                </small>
              </span>
              <ArrowUpRight />
            </button>
          ))}
        </Modal>
      )}
    </aside>
  )
}
