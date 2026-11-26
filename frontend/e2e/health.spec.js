import { expect, test } from '@playwright/test'
import { calm, nav, suspicious, useScenario } from './scenarios.js'

test.describe('Collector status and failures', () => {
  test('everything working: no notices and green health in the menu', async ({ page, request }) => {
    await useScenario(request, calm)
    await page.goto('/')
    const health = page.getByLabel('Collector status')
    await expect(health).toContainText('Capture: working')
    await expect(health).toContainText('Company database: working')
    await expect(health).toContainText('Windows notifications: working')
    await expect(page.getByRole('status')).toHaveCount(0)
  })

  test('without Npcap: shows a notice and the app keeps listing programs', async ({ page, request }) => {
    await useScenario(request, { ...calm, capture: 'unavailable' })
    await page.goto('/')
    await expect(page.getByRole('status')).toContainText("Can't measure how much data each program uses")
    await expect(page.getByText('Data measurement is not available')).toBeVisible()
    await expect(page.getByLabel('Collector status')).toContainText('Capture: unavailable')

    await nav(page, 'Programs').click()
    await expect(page.locator('.app-card')).toHaveCount(2)
  })

  test('without the company database: explains how to download it', async ({ page, request }) => {
    await useScenario(request, { ...calm, ip_database: 'missing', ip_owners: {} })
    await page.goto('/')
    await expect(page.getByRole('status')).toContainText('python -m netlens.ipdb')
    await expect(page.getByLabel('Collector status')).toContainText('Company database: missing')
  })

  test('Windows notifications failing: shows a notice without hiding the alerts', async ({ page, request }) => {
    await useScenario(request, { ...suspicious, notifications: 'unavailable' })
    await page.goto('/')
    await expect(page.getByRole('status')).toContainText("Windows notifications aren't working", {
      timeout: 10_000,
    })
    await expect(page.locator('.tile', { has: page.getByText('Alerts', { exact: true }) })).toContainText(
      'danger',
    )
  })

  test('collector down: shows the error and the status at the top', async ({ page, request }) => {
    await useScenario(request, calm)
    await page.route('**/api/snapshot*', (route) => route.abort())
    await page.goto('/')
    await expect(page.getByRole('alert')).toContainText('Is it running?')
    await expect(page.getByText('No connection to the collector')).toBeVisible()
  })
})
