import { expect, test } from '@playwright/test'
import { calm, nav, useScenario } from './scenarios.js'

test.describe('Programs', () => {
  test.beforeEach(async ({ page, request }) => {
    await useScenario(request, {
      ...calm,
      connections: [...calm.connections, { pid: 30, process: 'node.exe', ip: '127.0.0.1', port: 5173 }],
    })
    await page.goto('/')
    await nav(page, 'Programs').click()
  })

  test('lists the programs and opens the destinations of each one', async ({ page }) => {
    await expect(page.locator('.app-card')).toHaveCount(2)
    const chrome = page.locator('.app-card', { hasText: 'Google Chrome' })
    await expect(chrome).toContainText('Browser')
    await expect(chrome).toContainText('total ↓ 6 MB ↑ 1 MB')

    await chrome.getByRole('button').first().click()
    const rows = chrome.getByRole('row')
    await expect(rows).toHaveCount(3) // header + 2 destinations
    await expect(chrome).toContainText('mail.google.com')
    await expect(chrome).toContainText('United States')
    await expect(chrome).toContainText('Secure connection (HTTPS)')
  })

  test('search by company, site and country', async ({ page }) => {
    const search = page.getByLabel('Search')
    await search.fill('sweden')
    await expect(page.locator('.app-card')).toHaveCount(1)
    await expect(page.locator('.app-card')).toContainText('Spotify')

    await search.fill('mail.google')
    await expect(page.locator('.app-card')).toContainText('Google Chrome')

    await search.fill('netflix')
    await expect(page.getByText('No programs match this search.')).toBeVisible()
  })

  test('connections inside the PC only show up when requested', async ({ page }) => {
    await expect(page.locator('.app-card', { hasText: 'Node.js' })).toHaveCount(0)
    await page.getByLabel('Show connections inside this PC').check()
    await expect(page.locator('.app-card', { hasText: 'Node.js' })).toBeVisible({ timeout: 10_000 })
  })
})

test('no program on the network', async ({ page, request }) => {
  await useScenario(request, {})
  await page.goto('/')
  await nav(page, 'Programs').click()
  await expect(page.getByText('No program is using the network right now.')).toBeVisible()
})
