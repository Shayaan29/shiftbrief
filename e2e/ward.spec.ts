import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, openWard } from './helpers'

test('ward list loads from the FHIR mock and passes axe', async ({ page }) => {
  await openWard(page)
  await expect(page.getByText('Showing 20 of 20')).toBeVisible()
  await expect(page.getByRole('listitem').first()).toContainText('High')
  await expectNoAxeViolations(page)
})

test('risk filter and search are kept in the URL', async ({ page }) => {
  await openWard(page)
  await page.getByRole('button', { name: /^High/ }).click()
  await expect(page.getByText('Showing 2 of 20')).toBeVisible()
  await expect(page).toHaveURL(/risk=high/)
  await page.reload()
  await expect(page.getByText('Showing 2 of 20')).toBeVisible()
})

test('500 patients render through a virtualised list', async ({ page }) => {
  await openWard(page, '?patients=500')
  await expect(page.getByText('Showing 500 of 500')).toBeVisible()
  const rendered = await page.getByRole('listitem').count()
  expect(rendered).toBeLessThan(80)
  await page.keyboard.press('End')
  await expect(page.locator('li[aria-posinset="500"]')).toBeVisible()
})

test('German interface sets the page language', async ({ page }) => {
  await openWard(page)
  await page.getByRole('button', { name: 'de', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Stationsübersicht' })).toBeAttached()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expectNoAxeViolations(page)
})
