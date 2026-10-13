import { expect, test } from '@playwright/test'
import { nav, useScenario, withHistory } from './scenarios.js'

test.describe('Histórico', () => {
  test('resumo, barras empilhadas, ranking e troca de período', async ({ page, request }) => {
    await useScenario(request, withHistory)
    await page.goto('/')
    await nav(page, 'Histórico').click()

    // 3 dias atras + ontem (historico semeado) + hoje (trafego do cenario)
    const total = page.locator('.tile', { has: page.getByText('Total no período', { exact: true }) })
    await expect(total).toContainText('146 MB')
    await expect(page.getByText(/Nos últimos 7 dias o PC baixou 101 MB e enviou 45 MB/)).toBeVisible()

    const slots = page.getByTestId('bar-slot')
    await expect(slots).toHaveCount(7)
    // ontem: Chrome + Spotify, baixado na base e enviado em cima
    const yesterday = slots.nth(5)
    await expect(yesterday.locator('.seg')).toHaveCount(2)
    await expect(yesterday.locator('.seg').first()).toHaveClass(/seg-up/)
    await yesterday.hover()
    await expect(page.getByRole('tooltip')).toContainText('90 MB')
    await expect(page.getByRole('tooltip')).toContainText('4 MB')

    await expect(page.locator('.share-list li').first()).toContainText('Google Chrome')
    await expect(page.locator('.share-list li').first()).toContainText('49%')

    await page.getByRole('button', { name: 'Ver como tabela' }).click()
    await expect(page.locator('.usage-chart table tbody tr')).toHaveCount(7)

    await page.getByRole('button', { name: 'Hoje' }).click()
    await expect(page.getByText(/^Hoje o PC baixou 9 MB e enviou 1 MB/)).toBeVisible()
    await page.getByRole('button', { name: '30 dias' }).click()
    await expect(page.getByText(/Nos últimos 30 dias/)).toBeVisible()
  })

  test('período sem dados explica que nada foi gravado', async ({ page, request }) => {
    await useScenario(request, {})
    await page.goto('/')
    await nav(page, 'Histórico').click()
    await expect(page.getByText(/ainda não há dados guardados/)).toBeVisible()
    await expect(page.getByText('Nenhum uso registrado neste período.')).toBeVisible()
    await expect(page.getByText('Nenhum alerta neste período.')).toBeVisible()
  })

  test('erro da API do histórico aparece para o usuário', async ({ page, request }) => {
    await useScenario(request, withHistory)
    await page.route('**/api/history*', (route) => route.fulfill({ status: 500, body: '{}' }))
    await page.goto('/')
    await nav(page, 'Histórico').click()
    await expect(page.getByRole('alert')).toContainText('erro 500')
  })
})
