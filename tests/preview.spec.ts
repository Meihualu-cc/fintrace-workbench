import { test, expect } from '@playwright/test'
test('主要断点无横向溢出，图表随容器更新', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await expect(page.locator('.chart svg')).toBeVisible()
  for (const [width, height] of [
    [1440, 970],
    [1280, 800],
    [1030, 920],
    [390, 840],
    [360, 740],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(() =>
        page
          .locator('.chart svg')
          .evaluate((el) =>
            Math.abs(
              el.getBoundingClientRect().width -
                el.parentElement!.parentElement!.getBoundingClientRect().width,
            ),
          ),
      )
      .toBeLessThan(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    if (process.env.CAPTURE) await page.screenshot({ path: `test-results/${width}.png` })
  }
  expect(errors).toEqual([])
})
