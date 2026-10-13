import { expect, test } from '@playwright/test'
import { calm, nav, useScenario } from './scenarios.js'

test('o tema escolhido fica salvo depois de recarregar', async ({ page, request }) => {
  await useScenario(request, calm)
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.getByRole('button', { name: 'Usar tema claro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Usar tema escuro' })).toBeVisible()
})

test.describe('@celular', () => {
  for (const pageName of ['Visão geral', 'Programas', 'Histórico', 'Alertas']) {
    test(`${pageName} cabe na tela sem rolar para o lado`, async ({ page, request }) => {
      await useScenario(request, calm)
      await page.goto('/')
      await nav(page, pageName).click()
      await expect(page.getByRole('heading', { name: pageName, level: 1 })).toBeVisible()
      await page.waitForTimeout(500)

      if (pageName === 'Programas') {
        await page.locator('.app-header').first().click()
      }

      const overflow = await page.evaluate(() => {
        const width = document.documentElement.clientWidth
        const scroll = document.documentElement.scrollWidth
        const cut = [...document.querySelectorAll('.main *')]
          .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().right > width + 1)
          .map((el) => `${el.tagName}.${el.className}`)
        return { width, scroll, cut: cut.slice(0, 5) }
      })
      expect(overflow.scroll).toBe(overflow.width)
      expect(overflow.cut).toEqual([])
    })
  }
})
