import { expect, test } from '@playwright/test'
import { calm, nav, useScenario } from './scenarios.js'

test.describe('Programas', () => {
  test.beforeEach(async ({ page, request }) => {
    await useScenario(request, {
      ...calm,
      connections: [...calm.connections, { pid: 30, process: 'node.exe', ip: '127.0.0.1', port: 5173 }],
    })
    await page.goto('/')
    await nav(page, 'Programas').click()
  })

  test('lista os programas e abre os destinos de cada um', async ({ page }) => {
    await expect(page.locator('.app-card')).toHaveCount(2)
    const chrome = page.locator('.app-card', { hasText: 'Google Chrome' })
    await expect(chrome).toContainText('Navegador')
    await expect(chrome).toContainText('total ↓ 6 MB ↑ 1 MB')

    await chrome.getByRole('button').first().click()
    const rows = chrome.getByRole('row')
    await expect(rows).toHaveCount(3) // cabecalho + 2 destinos
    await expect(chrome).toContainText('mail.google.com')
    await expect(chrome).toContainText('Estados Unidos')
    await expect(chrome).toContainText('Conexão segura (HTTPS)')
  })

  test('busca por empresa, site e país', async ({ page }) => {
    const search = page.getByLabel('Buscar')
    await search.fill('suécia')
    await expect(page.locator('.app-card')).toHaveCount(1)
    await expect(page.locator('.app-card')).toContainText('Spotify')

    await search.fill('mail.google')
    await expect(page.locator('.app-card')).toContainText('Google Chrome')

    await search.fill('netflix')
    await expect(page.getByText('Nenhum programa encontrado para essa busca.')).toBeVisible()
  })

  test('conexões internas do PC só aparecem quando pedidas', async ({ page }) => {
    await expect(page.locator('.app-card', { hasText: 'Node.js' })).toHaveCount(0)
    await page.getByLabel('Mostrar conexões internas do PC').check()
    await expect(page.locator('.app-card', { hasText: 'Node.js' })).toBeVisible({ timeout: 10_000 })
  })
})

test('sem nenhum programa na rede', async ({ page, request }) => {
  await useScenario(request, {})
  await page.goto('/')
  await nav(page, 'Programas').click()
  await expect(page.getByText('Nenhum programa está usando a rede agora.')).toBeVisible()
})
