import { expect, test } from '@playwright/test'
import { calm, nav, notifications, suspicious, useScenario, withTracker } from './scenarios.js'

const DANGER_TITLE = 'atualizador está rodando da pasta de arquivos temporários'

test.describe('Alertas', () => {
  test('programa suspeito: perigo no painel, no menu, na página de alertas e no Windows', async ({ page, request }) => {
    await useScenario(request, suspicious)
    await page.goto('/')

    const alertsTile = page.locator('.tile', { has: page.getByText('Alertas', { exact: true }) })
    await expect(alertsTile).toContainText('2 de perigo')
    await expect(page.getByLabel(/alertas novos/)).toBeVisible()
    await expect(page.getByRole('region', { name: 'Alertas recentes' })).toContainText(DANGER_TITLE)

    await nav(page, 'Alertas').click()
    const danger = page.locator('.alert-perigo', { hasText: DANGER_TITLE })
    await expect(danger).toContainText('Perigo')
    await expect(danger).toContainText('já enviou 150 MB')
    await expect(danger).toContainText('C:\\Users\\ana\\AppData\\Local\\Temp\\atualizador.exe')
    await expect(page.locator('.alert-perigo', { hasText: 'Programa desconhecido enviando dados' })).toBeVisible()

    // Cada alerta vira uma notificacao do Windows uma vez so, mesmo com varias leituras
    await page.waitForTimeout(7_000)
    const sent = await notifications(request)
    expect(sent.map((n) => n.title).sort()).toEqual(
      [DANGER_TITLE, 'Programa desconhecido enviando dados: atualizador', 'atualizador enviou dados para servidores não identificados'].sort(),
    )
  })

  test('"Entendi" esconde o alerta, sobrevive ao recarregar e pode ser revisto', async ({ page, request }) => {
    await useScenario(request, suspicious)
    await page.goto('/')
    await nav(page, 'Alertas').click()

    const danger = page.locator('.alert-perigo', { hasText: DANGER_TITLE })
    await danger.getByRole('button', { name: 'Entendi' }).click()
    await expect(danger).toBeHidden()

    await page.reload()
    await nav(page, 'Alertas').click()
    await expect(page.locator('.alert-atencao').first()).toBeVisible()
    await expect(page.locator('.alert-perigo', { hasText: DANGER_TITLE })).toBeHidden()

    await page.getByRole('button', { name: /Mostrar 1 alerta já visto/ }).click()
    await expect(page.locator('.alert-perigo', { hasText: DANGER_TITLE })).toBeVisible()
  })

  test('PC tranquilo não gera alerta nem notificação', async ({ page, request }) => {
    await useScenario(request, calm)
    await page.goto('/')
    await nav(page, 'Alertas').click()
    await expect(page.getByText('Nenhum comportamento estranho encontrado até agora.')).toBeVisible()
    await expect(page.getByLabel(/alertas novos/)).toHaveCount(0)
    expect(await notifications(request)).toEqual([])
  })

  test('rastreador vira alerta informativo e é marcado no destino', async ({ page, request }) => {
    await useScenario(request, withTracker)
    await page.goto('/')
    await nav(page, 'Alertas').click()
    await expect(page.locator('.alert-info')).toContainText('Google Chrome conversou com 1 rastreador')
    await expect(page.getByLabel(/alertas novos/)).toHaveCount(0) // informativo nao conta no menu
    expect(await notifications(request)).toEqual([]) // nem notifica

    await nav(page, 'Programas').click()
    await page.locator('.app-card', { hasText: 'Google Chrome' }).getByRole('button').first().click()
    await expect(page.locator('.badge-tracker')).toHaveAttribute('title', 'Google Analytics')
  })
})
