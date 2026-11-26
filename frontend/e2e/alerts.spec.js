import { expect, test } from '@playwright/test'
import { calm, nav, notifications, suspicious, useScenario, withTracker } from './scenarios.js'

const DANGER_TITLE = 'updater is running from the temporary files folder'

test.describe('Alerts', () => {
  test('suspicious program: danger on the dashboard, in the menu, on the alerts page and in Windows', async ({ page, request }) => {
    await useScenario(request, suspicious)
    await page.goto('/')

    const alertsTile = page.locator('.tile', { has: page.getByText('Alerts', { exact: true }) })
    await expect(alertsTile).toContainText('2 danger')
    await expect(page.getByLabel(/new alert/)).toBeVisible()
    await expect(page.getByRole('region', { name: 'Recent alerts' })).toContainText(DANGER_TITLE)

    await nav(page, 'Alerts').click()
    const danger = page.locator('.alert-danger', { hasText: DANGER_TITLE })
    await expect(danger).toContainText('Danger')
    await expect(danger).toContainText('already sent 150 MB')
    await expect(danger).toContainText('C:\\Users\\ana\\AppData\\Local\\Temp\\updater.exe')
    await expect(page.locator('.alert-danger', { hasText: 'Unknown program sending data' })).toBeVisible()

    // Each alert becomes a Windows notification only once, even across several readings
    await page.waitForTimeout(7_000)
    const sent = await notifications(request)
    expect(sent.map((n) => n.title).sort()).toEqual(
      [DANGER_TITLE, 'Unknown program sending data: updater', 'updater sent data to unidentified servers'].sort(),
    )
  })

  test('"Got it" hides the alert, survives a reload and can be reviewed', async ({ page, request }) => {
    await useScenario(request, suspicious)
    await page.goto('/')
    await nav(page, 'Alerts').click()

    const danger = page.locator('.alert-danger', { hasText: DANGER_TITLE })
    await danger.getByRole('button', { name: 'Got it' }).click()
    await expect(danger).toBeHidden()

    await page.reload()
    await nav(page, 'Alerts').click()
    await expect(page.locator('.alert-warning').first()).toBeVisible()
    await expect(page.locator('.alert-danger', { hasText: DANGER_TITLE })).toBeHidden()

    await page.getByRole('button', { name: /Show 1 alert already seen/ }).click()
    await expect(page.locator('.alert-danger', { hasText: DANGER_TITLE })).toBeVisible()
  })

  test('a quiet PC produces no alerts or notifications', async ({ page, request }) => {
    await useScenario(request, calm)
    await page.goto('/')
    await nav(page, 'Alerts').click()
    await expect(page.getByText('No unusual behavior found so far.')).toBeVisible()
    await expect(page.getByLabel(/new alert/)).toHaveCount(0)
    expect(await notifications(request)).toEqual([])
  })

  test('a tracker becomes an info alert and is flagged on the destination', async ({ page, request }) => {
    await useScenario(request, withTracker)
    await page.goto('/')
    await nav(page, 'Alerts').click()
    await expect(page.locator('.alert-info')).toContainText('Google Chrome talked to 1 tracker')
    await expect(page.getByLabel(/new alert/)).toHaveCount(0) // info alerts do not count in the menu
    expect(await notifications(request)).toEqual([]) // nor notify

    await nav(page, 'Programs').click()
    await page.locator('.app-card', { hasText: 'Google Chrome' }).getByRole('button').first().click()
    await expect(page.locator('.badge-tracker')).toHaveAttribute('title', 'Google Analytics')
  })
})
