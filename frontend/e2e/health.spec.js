import { expect, test } from '@playwright/test'
import { calm, nav, suspicious, useScenario } from './scenarios.js'

test.describe('Estado do coletor e falhas', () => {
  test('tudo funcionando: sem avisos e saúde verde no menu', async ({ page, request }) => {
    await useScenario(request, calm)
    await page.goto('/')
    const health = page.getByLabel('Estado do coletor')
    await expect(health).toContainText('Captura: funcionando')
    await expect(health).toContainText('Base de empresas: funcionando')
    await expect(health).toContainText('Avisos do Windows: funcionando')
    await expect(page.getByRole('status')).toHaveCount(0)
  })

  test('sem Npcap: avisa e o app continua listando os programas', async ({ page, request }) => {
    await useScenario(request, { ...calm, capture: 'unavailable' })
    await page.goto('/')
    await expect(page.getByRole('status')).toContainText('Não dá para medir quantos dados cada programa usa')
    await expect(page.getByText('A medição de dados não está disponível')).toBeVisible()
    await expect(page.getByLabel('Estado do coletor')).toContainText('Captura: indisponível')

    await nav(page, 'Programas').click()
    await expect(page.locator('.app-card')).toHaveCount(2)
  })

  test('sem a base de empresas: avisa como baixar', async ({ page, request }) => {
    await useScenario(request, { ...calm, ip_database: 'missing', ip_owners: {} })
    await page.goto('/')
    await expect(page.getByRole('status')).toContainText('python -m wiresharkeasy.ipdb')
    await expect(page.getByLabel('Estado do coletor')).toContainText('Base de empresas: ausente')
  })

  test('notificações do Windows falhando: avisa sem esconder os alertas', async ({ page, request }) => {
    await useScenario(request, { ...suspicious, notifications: 'unavailable' })
    await page.goto('/')
    await expect(page.getByRole('status')).toContainText('Os avisos do Windows não estão funcionando', {
      timeout: 10_000,
    })
    await expect(page.locator('.tile', { has: page.getByText('Alertas', { exact: true }) })).toContainText(
      'de perigo',
    )
  })

  test('coletor fora do ar: mostra o erro e o estado no topo', async ({ page, request }) => {
    await useScenario(request, calm)
    await page.route('**/api/snapshot*', (route) => route.abort())
    await page.goto('/')
    await expect(page.getByRole('alert')).toContainText('Ele está rodando?')
    await expect(page.getByText('Sem conexão com o coletor')).toBeVisible()
  })
})
