import {
  companies,
  inRange,
  label,
  metricIds,
  metrics,
  tickers,
  valueAt,
  fmt,
  unit,
  type Asset,
  type Evidence,
  type Metric,
  type View,
} from './finance'

export type Brief = { text: string; refs: Evidence[] }

const names = (asset: Asset) => companies[asset.id].name
const mentions = (q: string) =>
  tickers.filter((id) =>
    [id, companies[id].name, ...companies[id].alias.split(' ')].some((name) =>
      q.toLowerCase().includes(name.toLowerCase()),
    ),
  )

export function comparison(assets: Asset[], metric: Metric, year: number, diff = false): Brief {
  const refs = assets
    .map((asset) => ({ asset, metric, year, diff }))
    .filter((e) => valueAt(e) !== null)
    .sort((a, b) => valueAt(b)! - valueAt(a)!)
  const previous = refs.map((e) => valueAt({ ...e, year: year - 1 }))
  const changes = refs.map((e) => valueAt({ ...e, diff: true }))
  const paragraphs = refs.map((e, i) => {
    const now = label({ ...e, diff: false })
    const change = valueAt({ ...e, diff: true })
    const top = refs.length > 1 && i === 0 && valueAt(e)! > valueAt(refs[1])!
    const changeText =
      change === null
        ? ''
        : change === 0
          ? '，同比持平'
          : '，同比' + (change > 0 ? '增长' : '下降') + ' ' + fmt(Math.abs(change), unit(metric, true))
    const name = '**' + names(e.asset) + '**'
    const cite = '。[' + (i + 1) + ']'
    if (diff)
      return (
        name +
        ' 的' +
        metrics[metric] +
        '同比变动为 **' +
        label(e) +
        '**' +
        (top ? '，居首位' : '') +
        '，本年数值为 ' +
        now +
        cite
      )
    const last = previous[i]
    const rank = 1 + refs.filter((r) => valueAt(r)! > valueAt(e)!).length
    const priorRank = last === null ? rank : 1 + previous.filter((n) => n !== null && n > last).length
    const moved = priorRank > rank && previous.every((n) => n !== null)
    const onlyFall =
      refs.length > 1 &&
      change !== null &&
      change < 0 &&
      changes.every((c, j) => i === j || (c !== null && c >= 0))
    const lead = moved ? ' 从第 ' + priorRank + ' 位升至第 ' + rank + ' 位，' : ' '
    const tail = onlyFall ? '，是唯一同比下降的公司' : top && !moved ? '，位居首位' : ''
    return name + lead + metrics[metric] + '为 **' + now + '**' + changeText + tail + cite
  })
  if (!refs.length) return { text: '该财年缺少可比数据，请更换年份或指标。', refs }
  if (refs.length < assets.length) paragraphs.push('缺少可比数据的公司未参与排序。')
  return { text: paragraphs.join('\n\n'), refs }
}

const filters: [RegExp, Metric][] = [
  [/净利率|利润率|margin/i, 'margin'],
  [/营业利润|经营利润|operating income/i, 'operating'],
  [/现金流|cash flow/i, 'cash'],
  [/营收|收入|revenue/i, 'revenue'],
  [/净利润|盈利|net income/i, 'net'],
]

// A deliberately narrow, offline query engine. Never invent explanations for a change.
export function localAnswer(question: string, assets: Asset[], view: View): Brief {
  const empty = (text: string) => ({ text, refs: [] })
  const ids = mentions(question)
  const selection = ids.length ? assets.filter((a) => ids.includes(a.id)) : assets
  if (ids.length > selection.length)
    return empty('有公司不在本次对比中，请先将它加入工作台并确认数据已加载。')
  const metric = filters.find(([r]) => r.test(question))?.[1] ?? view.metric
  const dates = question.match(/(?:19|20)\d{2}/g)?.map(Number) ?? []
  if (dates.some((y) => y < view.start || y > view.end))
    return empty('提问年份超出当前时间范围，请调整工作台的年份后重试。')
  if (/为什么|原因|为何|如何解释|投资|估值|股价|买入|推荐|市盈率|预测|毛利/.test(question))
    return empty(
      '现有报表只支持核对财务数字，无法据此判断原因、估值或未来走势。可以询问净利润、营收、营业利润、净利率和经营现金流。',
    )
  if (
    !ids.length &&
    !dates.length &&
    !filters.some(([r]) => r.test(question)) &&
    !/对比|最高|最快|增长|最低|排名|趋势|变化|同比|增速|走势/.test(question)
  )
    return empty('本地演示支持对比、同比排序和趋势查询。试试“谁的营收增速最高？”或“对比净利率”。')
  const diff = /同比|增速|增长率|最快|涨幅|提升最多/.test(question)
  if (/趋势|走势|历年|变化/.test(question) || dates.length > 1) {
    const span =
      dates.length > 1 ? [Math.min(...dates), Math.max(...dates)] : [view.start, dates[0] ?? view.end]
    const refs: Evidence[] = []
    const summary = selection.map((asset) => {
      const sequence = inRange(view)
        .filter((y) => y >= span[0] && y <= span[1])
        .map((year) => {
          const e = { asset, year, metric, diff }
          return valueAt(e) === null
            ? year + ' 年缺失'
            : year + ' 年 ' + label(e) + '[' + refs.push(e) + ']'
        })
      return '**' + names(asset) + '** ' + sequence.join('，') + '。'
    })
    return { text: metrics[metric] + (diff ? '同比' : '') + '走势\n\n' + summary.join('\n\n'), refs }
  }
  const year = dates[0] ?? view.end
  const answer = comparison(selection, metric, year, diff)
  return {
    ...answer,
    text:
      year +
      ' 年' +
      metrics[metric] +
      (diff ? '同比' : '') +
      (selection.length > 1 ? '对比' : '') +
      '\n\n' +
      answer.text,
  }
}

export function evidenceTable(assets: Asset[], view: View): Brief {
  const refs: Evidence[] = []
  const lines = assets.flatMap((asset) =>
    inRange(view).flatMap((year) =>
      metricIds.map((metric) => {
        const e = { asset, year, metric }
        if (valueAt(e) === null) return ''
        return `[${refs.push(e)}] ${names(asset)} (${asset.id}) ${year} ${metrics[metric]} ${label(e)} 同比 ${label({ ...e, diff: true })}`
      }),
    ),
  )
  return { text: lines.filter(Boolean).join('\n'), refs }
}

export async function* typeAnswer(text: string, signal: AbortSignal) {
  for (let i = 0; i < text.length; i += 3) {
    signal.throwIfAborted()
    await new Promise((resolve) => setTimeout(resolve, 32))
    signal.throwIfAborted()
    yield text.slice(i, i + 3)
  }
}
