import { expect, test } from '@playwright/test'
import { calm, nav, useScenario } from './scenarios.js'

test('the chosen theme is kept after a reload', async ({ page, request }) => {
  await useScenario(request, calm)
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.getByRole('button', { name: 'Use light theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeVisible()
})

test.describe('@mobile', () => {
  for (const pageName of ['Overview', 'Programs', 'History', 'Alerts']) {
    test(`${pageName} fits the screen without horizontal scrolling`, async ({ page, request }) => {
      await useScenario(request, calm)
      await page.goto('/')
      await nav(page, pageName).click()
      await expect(page.getByRole('heading', { name: pageName, level: 1 })).toBeVisible()
      await page.waitForTimeout(500)

      if (pageName === 'Programs') {
        await page.locator('.app-header').first().click()
      }

      const overflow = await page.evaluate(() => {
        const width = document.documentElement.clientWidth
        const scroll = document.documentElement.scrollWidth
        const cut = [...document.querySelectorAll('.main *')]
          .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().right > width + 1)
          .map((el) => `${el.tagName}.${el.className}`)
        return { width, scroll, cut: cut.slice(0, 5) }
      })
      expect(overflow.scroll).toBe(overflow.width)
      expect(overflow.cut).toEqual([])
    })
  }
})
