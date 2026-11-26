import { expect, test } from '@playwright/test'
import { MB, addTraffic, calm, useScenario } from './scenarios.js'

test.describe('Overview', () => {
  test.beforeEach(async ({ request }) => {
    await useScenario(request, calm)
  })

  test('shows the PC numbers, the top users and the destinations', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible()
    const tile = (label) => page.locator('.tile', { has: page.getByText(label, { exact: true }) })
    await expect(tile('Used today')).toContainText('10 MB') // 9 MB downloaded + 1 MB uploaded
    await expect(tile('Used today')).toContainText('↓ 9 MB · ↑ 1 MB')
    await expect(tile('Connected programs')).toContainText('2')
    await expect(tile('Alerts')).toContainText('all clear')

    const top = page.getByRole('region', { name: 'Programs that used the most' })
    await expect(top.getByRole('listitem').first()).toContainText('Google Chrome')
    await expect(top.getByRole('listitem').first()).toContainText('7 MB')

    const destinations = page.getByRole('region', { name: 'Top destinations' })
    await expect(destinations.getByRole('row').nth(1)).toContainText('Google')
    await expect(destinations.getByRole('row').nth(1)).toContainText('mail.google.com')
    await expect(destinations).toContainText('Cloudflare (content delivery network)')
    await expect(destinations).toContainText('Spotify')
    await expect(destinations).toContainText('Sweden')

    await expect(page.getByRole('region', { name: 'Recent alerts' })).toContainText(
      'No unusual behavior right now.',
    )
  })

  test('the live chart appears and shows new traffic', async ({ page, request }) => {
    await page.goto('/')
    const plot = page.getByTestId('live-plot')
    await expect(plot).toBeVisible({ timeout: 15_000 }) // needs two readings

    await addTraffic(request, [{ local_port: 50000, ip: '142.250.79.46', sent: 0, received: 20 * MB }])
    const downloading = page.locator('.tile', { has: page.getByText('Downloading now', { exact: true }) })
    await expect(downloading.locator('.tile-value')).toHaveText(/MB\/s|KB\/s/, { timeout: 10_000 })

    await plot.hover()
    await expect(page.getByRole('tooltip')).toContainText('downloading')
    await expect(page.getByRole('tooltip')).toContainText('uploading')
  })

  test('clicking a program in the ranking opens its filtered page', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('region', { name: 'Programs that used the most' }).getByRole('button', { name: /Spotify/ }).click()

    await expect(page.getByRole('heading', { name: 'Programs', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Search')).toHaveValue('Spotify')
    await expect(page.locator('.app-card')).toHaveCount(1)
  })

  test('pause stops updating and resume goes back to live', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Pause' }).click()
    await expect(page.getByText('Paused')).toBeVisible()
    await page.getByRole('button', { name: 'Resume' }).click()
    await expect(page.getByText('Live', { exact: true })).toBeVisible()
  })
})
