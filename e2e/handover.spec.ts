import { expect, test } from '@playwright/test'
import { expectNoAxeViolations } from './helpers'

test('patient page and draft pass axe, and a citation highlights its source', async ({ page }) => {
  await page.goto('/#/patients/pat-2')
  await expect(page.getByRole('heading', { name: 'NEWS2 (latest observations)' })).toBeVisible()
  await expectNoAxeViolations(page)

  await page.getByRole('button', { name: 'Suggest draft' }).click()
  await expect(page.getByText('Draft — review required')).toBeVisible()
  await expectNoAxeViolations(page)

  const summary = page.getByRole('region', { name: 'Patient summary' })
  await summary
    .getByRole('button', { name: /^Source: Pulse/ })
    .first()
    .click()
  await expect(page.locator('[data-highlighted]').first()).toBeFocused()
})

test('give → reload mid-draft → submit → receive → confirm', async ({ page }) => {
  await page.goto('/#/patients/pat-9')
  const summary = page.getByRole('textbox', { name: /Patient summary/ })
  await expect(summary).toBeVisible()

  await page.getByText('Watcher', { exact: true }).click()
  await summary.fill('Community-acquired pneumonia, improving on ampicillin/sulbactam.')
  await page.getByRole('textbox', { name: 'Action 1' }).fill('Mobilise with physiotherapy at 10:00')
  await expect(page.getByText(/Draft saved/)).toBeVisible()

  // A tablet crash or accidental reload must not lose the draft.
  await page.reload()
  await expect(page.getByRole('textbox', { name: /Patient summary/ })).toHaveValue(
    /Community-acquired pneumonia/,
  )
  await expect(page.getByRole('radio', { name: 'Watcher' })).toBeChecked()

  await page
    .getByRole('textbox', { name: /Situation awareness/ })
    .fill('If temperature rises above 38.5 °C, take blood cultures.')
  await page.getByRole('textbox', { name: /Handed over by/ }).fill('Anna Weber')
  await page.getByRole('button', { name: 'Submit handover' }).click()
  await expect(page.getByText('Waiting for receiver')).toBeVisible()

  await page
    .getByRole('textbox', { name: /Synthesis by receiver/ })
    .fill('Improving pneumonia, mobilise today.')
  await page.getByRole('textbox', { name: /Received by/ }).fill('Jonas Becker')
  await page.getByRole('checkbox', { name: /read back/ }).check()
  await page.getByRole('button', { name: 'Confirm receipt' }).click()
  await expect(page.getByText(/Received by Jonas Becker at/)).toBeVisible()

  await page.getByRole('link', { name: 'Back to ward' }).click()
  await page.getByRole('searchbox').fill('Bett 9')
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('listitem')).toContainText('Handed over')
})
