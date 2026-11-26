import { expect, type Cookie, type Page } from '@playwright/test'
import { submitLogin } from './login.ts'

// One live session per account keeps the suite under the real per-IP sign-in limit.
// Each reuse is checked first, so a session a test revoked is replaced by a fresh sign-in.
const sessions = new Map<string, Cookie[]>()

export async function signInAs(page: Page, email: string, path = '/workspace') {
  const cookies = sessions.get(email)
  if (cookies) {
    await page.context().addCookies(cookies)
    if ((await page.request.get('/api/v1/me')).ok()) {
      await page.goto(path)
      return
    }
    await page.context().clearCookies()
    sessions.delete(email)
  }

  await submitLogin(page, email)
  await expect(
    page.getByRole('navigation', {
      name: /^(Organization|Platform) navigation$/,
    }),
  ).toBeVisible()
  sessions.set(email, (await page.context().storageState()).cookies)
  await page.goto(path)
}
