import type { Page } from '@playwright/test'

export const browserPassword = 'browser-test-password-04'

export async function submitLogin(
  page: Page,
  address: string,
  secret = browserPassword,
) {
  await page.goto('/login')
  await page.getByLabel('Work email').fill(address)
  await page.getByLabel('Password', { exact: true }).fill(secret)
  await page.getByRole('button', { name: 'Sign in' }).click()
}
