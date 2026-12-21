import { ArrowUpRight, FileText } from 'lucide-react'
import {
  companies,
  filingAt,
  fmt,
  label,
  metrics,
  unit,
  valueAt,
  type Evidence,
  type Filing,
  type Metric,
  type Ticker,
} from '../finance'
import { Mark, Modal } from './Shared'
import './source.css'

type Line = Exclude<Metric, 'margin'>

// Captions depend on the filing's cover year, including its comparison columns.
function captions(id: Ticker, report: string): Record<Line, string> {
  const teslaLoss = id === 'TSLA' && report.includes('2020')
  const amazonLoss = id === 'AMZN' && report.includes('2022')
  const cashUsed = id === 'AMZN' || (id === 'NFLX' && report.includes('2020'))
  return {
    revenue: {
      GOOGL: 'Revenues',
      META: 'Revenue',
      AMZN: 'Total net sales',
      TSLA: 'Total revenues',
      NFLX: 'Revenues',
    }[id],
    operating:
      id === 'AMZN' || id === 'NFLX'
        ? 'Operating income'
        : teslaLoss
          ? 'Income (loss) from operations'
          : 'Income from operations',
    net: teslaLoss || amazonLoss ? 'Net income (loss)' : 'Net income',
    cash: cashUsed
      ? 'Net cash provided by (used in) operating activities'
      : 'Net cash provided by operating activities',
  }
}

function original(n: number | null, id: Ticker) {
  if (n === null) return '—'
  const digits = Math.round(Math.abs(n) * (id === 'NFLX' ? 1000 : 1)).toLocaleString('en-US')
  return n < 0 ? '(' + digits + ')' : digits
}

function Extract({ rows, id, metric }: { rows: Filing[]; id: Ticker; metric: Metric }) {
  const row = rows[0]
  const [report, ...statements] = row.section.split(/ · | & | \/ /)
  const statement = statements[metric === 'cash' ? 1 : 0]?.replace(
    /^Cash Flows/,
    'Consolidated Statements of Cash Flows',
  )
  const names = captions(id, report)
  const lines: Line[] = metric === 'margin' ? ['net', 'revenue'] : [metric]
  const anchor = row[lines[0]]
  const text = anchor === null ? '' : '#:~:text=' + encodeURIComponent(original(Math.abs(anchor), id))
  return (
    <article className="source-extract">
      <div className="source-heading">
        <strong>
          <FileText size={16} aria-hidden="true" />
          {report.replace(/^FY/, '')}
        </strong>
        <a href={row.url + text} target="_blank" rel="noopener noreferrer">
          打开 SEC 原文 <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
      <p lang="en">{statement || row.section}</p>
      <table aria-label={report + ' 取数明细'}>
        <thead>
          <tr>
            <th scope="col">原表项目</th>
            {rows.map((r) => (
              <th key={r.year} scope="col">
                {r.year}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((key) => (
            <tr key={key}>
              <th scope="row" lang="en">
                {names[key]}
              </th>
              {rows.map((r) => (
                <td key={r.year}>{original(r[key], id)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  )
}

export default function Source({ e, onClose }: { e: Evidence; onClose: () => void }) {
  const { asset, year, metric, diff } = e
  const { id } = asset
  const current = filingAt(asset, year)
  const previous = filingAt(asset, year - 1)
  const shared = previous && current?.url === previous.url
  const ratio = metric === 'margin'
  const result = valueAt(e)
  const change = valueAt({ ...e, diff: true })
  const base = valueAt({ ...e, year: year - 1, diff: false })

  return (
    <Modal title="数据溯源" kind="drawer" onClose={onClose}>
      <div className="source-sheet">
        <div className="source-company">
          <Mark id={id} size={24} />
          <strong>{companies[id].name}</strong>
          <span>{id}</span>
          <time dateTime={String(year)}>FY {year}</time>
        </div>
        <div className="source-result">
          <div>
            {metrics[metric]}
            {diff ? '同比' : ''}
          </div>
          <strong>{fmt(result, '', diff)}</strong> {result !== null && unit(metric, diff)}
          <div className="source-values">
            <span>
              {diff ? '本年' : '同比'} <b>{label({ ...e, diff: !diff })}</b>
            </span>
            <span>
              上年 <b>{fmt(base, unit(metric))}</b>
            </span>
          </div>
        </div>

        <section>
          <div className="source-heading">
            <h3>年报节选</h3>
            <span>单位 · {id === 'NFLX' ? '千美元' : '百万美元'}</span>
          </div>
          {current ? (
            <Extract id={id} metric={metric} rows={shared ? [current, previous] : [current]} />
          ) : (
            <p>未收录 {year} 财年的报表。</p>
          )}
          {previous && !shared && <Extract id={id} metric={metric} rows={[previous]} />}
          {(current || previous) && (
            <p className="source-note">
              年报可能包含往年数据，请按年份选列。若原文未定位到对应行，可按页码或搜索表中数字核对。
            </p>
          )}
        </section>

        <section className="source-method">
          <h3>计算口径</h3>
          {ratio ? (
            <p>净利率 = 合并净利润 ÷ 营业收入 × 100%</p>
          ) : (
            <p>原表金额 ÷ {id === 'NFLX' ? '100,000' : '100'} = 亿美元金额</p>
          )}
          <p>
            {ratio
              ? '同比变动 = 本年净利率 − 上年净利率（百分点）'
              : '同比 =（本年金额 − 上年金额）÷ 上年金额绝对值 × 100%'}
          </p>
          {change === null && (
            <p>{base === 0 && !ratio ? '上年金额为零' : '缺少可比数据'}，同比不适用。</p>
          )}
          {id === 'TSLA' && (ratio || metric === 'net') && <p>合并净利润包含非控股权益损益。</p>}
          <p className="source-note">原表括号内的金额为负数。按原始金额计算，结果保留两位小数。</p>
        </section>
      </div>
    </Modal>
  )
}
