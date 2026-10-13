import { expect, test } from '@playwright/test'
import { MB, addTraffic, calm, useScenario } from './scenarios.js'

test.describe('Visão geral', () => {
  test.beforeEach(async ({ request }) => {
    await useScenario(request, calm)
  })

  test('mostra os números do PC, quem mais usou e os destinos', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'Visão geral', level: 1 })).toBeVisible()
    const tile = (label) => page.locator('.tile', { has: page.getByText(label, { exact: true }) })
    await expect(tile('Usado hoje')).toContainText('10 MB') // 9 MB baixados + 1 MB enviado
    await expect(tile('Usado hoje')).toContainText('↓ 9 MB · ↑ 1 MB')
    await expect(tile('Programas conectados')).toContainText('2')
    await expect(tile('Alertas')).toContainText('tudo tranquilo')

    const top = page.getByRole('region', { name: 'Programas que mais usaram' })
    await expect(top.getByRole('listitem').first()).toContainText('Google Chrome')
    await expect(top.getByRole('listitem').first()).toContainText('7 MB')

    const destinations = page.getByRole('region', { name: 'Principais destinos' })
    await expect(destinations.getByRole('row').nth(1)).toContainText('Google')
    await expect(destinations.getByRole('row').nth(1)).toContainText('mail.google.com')
    await expect(destinations).toContainText('Cloudflare (rede de entrega de conteúdo)')
    await expect(destinations).toContainText('Spotify')
    await expect(destinations).toContainText('Suécia')

    await expect(page.getByRole('region', { name: 'Alertas recentes' })).toContainText(
      'Nenhum comportamento estranho agora.',
    )
  })

  test('o gráfico ao vivo aparece e mostra o tráfego novo', async ({ page, request }) => {
    await page.goto('/')
    const plot = page.getByTestId('live-plot')
    await expect(plot).toBeVisible({ timeout: 15_000 }) // precisa de duas leituras

    await addTraffic(request, [{ local_port: 50000, ip: '142.250.79.46', sent: 0, received: 20 * MB }])
    const downloading = page.locator('.tile', { has: page.getByText('Baixando agora', { exact: true }) })
    await expect(downloading.locator('.tile-value')).toHaveText(/MB\/s|KB\/s/, { timeout: 10_000 })

    await plot.hover()
    await expect(page.getByRole('tooltip')).toContainText('baixando')
    await expect(page.getByRole('tooltip')).toContainText('enviando')
  })

  test('clicar num programa do ranking abre a página dele filtrada', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('region', { name: 'Programas que mais usaram' }).getByRole('button', { name: /Spotify/ }).click()

    await expect(page.getByRole('heading', { name: 'Programas', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Buscar')).toHaveValue('Spotify')
    await expect(page.locator('.app-card')).toHaveCount(1)
  })

  test('pausar para de atualizar e continuar volta ao vivo', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Pausar' }).click()
    await expect(page.getByText('Pausado')).toBeVisible()
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.getByText('Ao vivo', { exact: true })).toBeVisible()
  })
})
