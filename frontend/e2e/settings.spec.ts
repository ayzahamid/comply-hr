import { expect, test, type Page } from '@playwright/test'
import { submitLogin } from './login.ts'

async function saveIndustry(page: Page, industry: string) {
  await page.getByLabel('Industry').fill(industry)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
}

test('updates organization settings through the real backend', async ({
  page,
}) => {
  await submitLogin(page, 'admin@browser.example.test')
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(
    page.getByRole('heading', { name: 'Organization settings' }),
  ).toBeVisible()
  await expect(page.getByLabel('Organization name')).toHaveValue('Harbor Works')
  await saveIndustry(page, 'Logistics')
  await page.reload()
  await expect(page.getByLabel('Industry')).toHaveValue('Logistics')
  await saveIndustry(page, 'Technology')
})
