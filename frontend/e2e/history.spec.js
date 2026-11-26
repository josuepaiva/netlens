import { expect, test } from '@playwright/test'
import { nav, useScenario, withHistory } from './scenarios.js'

test.describe('History', () => {
  test('summary, stacked bars, ranking and period switching', async ({ page, request }) => {
    await useScenario(request, withHistory)
    await page.goto('/')
    await nav(page, 'History').click()

    // 3 days ago + yesterday (seeded history) + today (the scenario's traffic)
    const total = page.locator('.tile', { has: page.getByText('Total in period', { exact: true }) })
    await expect(total).toContainText('146 MB')
    await expect(page.getByText(/In the last 7 days this PC downloaded 101 MB and uploaded 45 MB/)).toBeVisible()

    const slots = page.getByTestId('bar-slot')
    await expect(slots).toHaveCount(7)
    // yesterday: Chrome + Spotify, downloaded at the bottom and uploaded on top
    const yesterday = slots.nth(5)
    await expect(yesterday.locator('.seg')).toHaveCount(2)
    await expect(yesterday.locator('.seg').first()).toHaveClass(/seg-up/)
    await yesterday.hover()
    await expect(page.getByRole('tooltip')).toContainText('90 MB')
    await expect(page.getByRole('tooltip')).toContainText('4 MB')

    await expect(page.locator('.share-list li').first()).toContainText('Google Chrome')
    await expect(page.locator('.share-list li').first()).toContainText('49%')

    await page.getByRole('button', { name: 'View as table' }).click()
    await expect(page.locator('.usage-chart table tbody tr')).toHaveCount(7)

    await page.getByRole('button', { name: 'Today' }).click()
    await expect(page.getByText(/^Today this PC downloaded 9 MB and uploaded 1 MB/)).toBeVisible()
    await page.getByRole('button', { name: '30 days' }).click()
    await expect(page.getByText(/In the last 30 days/)).toBeVisible()
  })

  test('a period without data explains that nothing was recorded', async ({ page, request }) => {
    await useScenario(request, {})
    await page.goto('/')
    await nav(page, 'History').click()
    await expect(page.getByText(/there is no saved data yet/)).toBeVisible()
    await expect(page.getByText('No usage recorded in this period.')).toBeVisible()
    await expect(page.getByText('No alerts in this period.')).toBeVisible()
  })

  test('a history API error is shown to the user', async ({ page, request }) => {
    await useScenario(request, withHistory)
    await page.route('**/api/history*', (route) => route.fulfill({ status: 500, body: '{}' }))
    await page.goto('/')
    await nav(page, 'History').click()
    await expect(page.getByRole('alert')).toContainText('error 500')
  })
})
