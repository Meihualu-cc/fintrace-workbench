import { expect, test, type Page } from '@playwright/test'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('切换公司与财年、指标、图形，刷新后恢复，下载包含所有筛选结果', async ({ page }) => {
  await page.goto('./')
  await button(page, '移除 Meta').click()
  await button(page, '添加公司').click()
  await page.getByRole('dialog').getByText('Tesla', { exact: false }).click()
  await button(page, '选择时间范围').click()
  await button(page, '近 3 年').click()
  await button(page, '选择图表指标').click()
  await page.locator('.menu').getByText('营业收入').click()
  await button(page, '柱状图').click()
  await button(page, '同比').click()
  await page.reload()
  await expect(page.locator('.chart svg')).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(3)
  await expect(page.locator('.metric')).toHaveText('营业收入')
  await expect(button(page, '柱状图')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.feed h3')).toContainText('营业收入同比')
  await button(page, '历年明细').click()
  await expect(page.locator('.financial thead th')).toHaveText(['公司', 'FY 2025', 'FY 2024', 'FY 2023'])
  const download = page.waitForEvent('download')
  await button(page, '导出数据').click()
  expect((await download).suggestedFilename()).toBe('FinTrace_GOOGL_AMZN_TSLA_2023-2025.csv')
})

test('点击折线末端、表格和问答引用可回到同一 SEC 报表', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.chart svg')).toBeVisible()
  await expect(page.locator('.company')).toHaveCount(3)
  const point = page.locator('.chart svg path[stroke="#285EFF" i][fill="#fff"]').last()
  await expect(point).toBeVisible({ timeout: 3500 })
  await point.click()
  const links = page.getByRole('link', { name: '打开 SEC 原文' })
  const href = await links.getAttribute('href')
  expect(href).toMatch(/^https:\/\/www.sec.gov\/Archives\/.*goog-20251231.htm#:~:text=132%2C170$/)
  await expect(page.locator('.source-result')).toContainText('1,321.70')
  if (process.env.CAPTURE) await page.screenshot({ path: 'test-results/source.png' })
  await button(page, '关闭').click()
  await page.locator('td.selected button').first().click()
  await expect(links).toHaveAttribute('href', href!)
  await page.keyboard.press('Escape')
  await button(page, '查看引用 1').click()
  await expect(links).toHaveAttribute('href', href!)
})

test('排序、隐藏列、收藏、跨年溯源和原始金额换算', async ({ page }) => {
  await page.goto('./')
  await button(page, '按营业收入排序').click()
  await expect(page.locator('.company').first()).toContainText('Amazon')
  await button(page, '设置显示列').click()
  await page.locator('.menu').getByText('营业收入').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.financial thead th')).toHaveCount(5)
  await button(page, '收藏当前视图').click()
  await button(page, '移除 Amazon').click()
  await page.reload()
  await button(page, '我的收藏').click()
  await page.locator('dialog .listItem').first().click()
  await expect(page.locator('.company')).toHaveCount(3)
  await button(page, '表格财年').click()
  await button(page, 'FY 2023').click()
  await page
    .locator('.financial tbody tr')
    .first()
    .getByTitle(/净利率/)
    .click()
  await expect(page.getByRole('link', { name: '打开 SEC 原文' })).toHaveCount(2)
  await expect(page.locator('.source-sheet')).toContainText('合并净利润 ÷ 营业收入')
})

test('中止和重试保留提问快照，历史问答可恢复', async ({ page }) => {
  await page.goto('./')
  await button(page, '谁的净利润增速最快？').click()
  await button(page, '停止生成').click()
  await expect(page.getByText('已停止生成')).toBeVisible()
  await button(page, '移除 Alphabet').click()
  await button(page, '重新生成').click()
  await expect(page.getByText('正在生成…')).toHaveCount(0)
  await button(page, '查看引用 1').click()
  await expect(page.locator('.source-company')).toContainText('GOOGL')
  await button(page, '关闭').click()
  await button(page, '新对话').click()
  await expect(page.locator('.answer')).not.toContainText('Alphabet')
  await button(page, '历史问答').click()
  await page.locator('dialog .listItem').first().click()
  await expect(page.locator('.answer')).toContainText('Alphabet')
})

test('单一公司失败与恢复，区分零和缺值', async ({ page }) => {
  let fail = true
  await page.route('**/META.json', async (route) => {
    if (fail) return route.fulfill({ status: 503 })
    const res = await route.fetch()
    const rows = await res.json()
    rows.at(-1).net = 0
    rows.at(-1).operating = null
    await route.fulfill({ response: res, json: rows })
  })
  await page.goto('./')
  await expect(page.getByRole('alert')).toContainText('META')
  await expect(page.locator('.company')).toHaveCount(2)
  fail = false
  await button(page, '重试').click()
  const row = page.locator('tbody tr').filter({ hasText: 'Meta' })
  await expect(row.locator('td.selected')).toContainText('0.00')
  await expect(row.getByTitle(/营业利润/)).toHaveText('——')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('手机端表格可用且页面没有横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await expect(page.locator('.chart svg')).toBeVisible()
  await expect(page.locator('thead th').nth(1)).toHaveText('净利润')
  await button(page, 'AI 助手').click()
  await button(page, '查看引用 2').click()
  await expect(page.locator('.source-company')).toContainText('AMZN')
  await button(page, '关闭').click()
  await button(page, '关闭助手').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('演示中断后重试可恢复完整回答，仍能核对引用', async ({ page }) => {
  await page.goto('./')
  await button(page, '选择回答模式').click()
  await button(page, '模拟下次回答中断').click()
  await button(page, '对比各公司的经营现金流').click()
  await expect(page.locator('.errorText')).toContainText('模拟连接中断')
  await expect(page.locator('.answer')).toContainText('经营现金流')
  await button(page, '重新生成').click()
  await expect(button(page, '查看引用 3')).toBeVisible()
  await expect(page.locator('.errorText')).toHaveCount(0)
  await button(page, '查看引用 3').click()
  await expect(page.locator('.source-sheet')).toContainText('Cash Flows')
})

test('慢请求期间保留已到达的表格数据，等所选公司齐备再用全部数据回答', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/GOOGL.json', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('./', { waitUntil: 'domcontentloaded' })
  try {
    await expect(page.locator('.company')).toHaveCount(2)
    await expect(page.locator('.feed')).toContainText('正在加载所选公司财报')
    await expect(page.locator('.cite')).toHaveCount(0)
    const draft = page.getByLabel('输入研究问题')
    await draft.fill('对比各公司的净利润')
    await expect(button(page, '发送')).toBeDisabled()
    await draft.press('Enter')
    await expect(page.locator('.question')).toHaveCount(0)
    await expect(page.locator('.prompts')).toHaveCount(0)
  } finally {
    release()
  }
  await expect(page.locator('.company')).toHaveCount(3)
  await button(page, '发送').click()
  await expect(page.locator('.question')).toHaveText('对比各公司的净利润')
  await expect(page.locator('.cite')).toHaveCount(3)
  await expect(page.locator('.answer')).toContainText('Alphabet')
})
