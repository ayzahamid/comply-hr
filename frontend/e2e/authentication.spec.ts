import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { submitLogin } from './login.ts'

const email = 'amina@browser.example.test'

test('signs in, restores the session after refresh, and signs out', async ({
  page,
}) => {
  await submitLogin(page, email)
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await page.goto('/workspace')
  await expect(page.getByRole('main').getByText('Amina Khan')).toBeVisible()
  await expect(page.getByRole('main').getByText('Harbor Works')).toBeVisible()
  const authCookie = (await page.context().cookies()).find(
    (cookie) => cookie.name === 'session_id',
  )
  expect(authCookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' })

  await page.reload()
  await expect(page.getByRole('main').getByText('Amina Khan')).toBeVisible()
  await page.goto('/login')
  await expect(page).toHaveURL(/\/dashboard$/)

  const logout = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/v1/session') &&
      response.request().method() === 'DELETE',
  )
  await page.getByRole('button', { name: 'Sign out' }).click()
  expect((await logout).status()).toBe(204)
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/workspace')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('Amina Khan')).not.toBeVisible()
})

for (const scenario of [
  { name: 'wrong password', address: email, secret: 'wrong-password' },
  { name: 'unknown email', address: 'unknown@browser.example.test' },
  { name: 'inactive account', address: 'inactive@browser.example.test' },
  {
    name: 'pending organization with incorrect credentials',
    address: 'pending@browser.example.test',
    secret: 'wrong-password',
  },
]) {
  test(
    'rejects ' + scenario.name + ' with a generic error',
    async ({ page }) => {
      await submitLogin(page, scenario.address, scenario.secret)
      await expect(page.getByRole('alert')).toContainText(
        'The email address or password is incorrect.',
      )
      await expect(page).toHaveURL(/\/login$/)
    },
  )
}

for (const scenario of [
  { status: 'pending', title: 'Awaiting approval' },
  { status: 'suspended', title: 'Organization suspended' },
]) {
  test(
    'shows the status of a ' +
      scenario.status +
      ' organization after credential proof',
    async ({ page }) => {
      await submitLogin(page, scenario.status + '@browser.example.test')
      await expect(
        page.getByRole('heading', { name: scenario.title }),
      ).toBeVisible()
      expect((await page.request.get('/api/v1/me')).status()).toBe(401)
    },
  )
}

test('redirects direct protected navigation before displaying account content', async ({
  page,
}) => {
  await page.goto('/workspace')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Your account' })).toHaveCount(
    0,
  )
})

test('signs a platform administrator in without an organization', async ({
  page,
}) => {
  await submitLogin(page, 'platform@browser.example.test')
  await expect(page.getByText('Platform administrator')).toBeVisible()
  await expect(page.getByText('Platform Khan')).toBeVisible()
})

for (const action of ['expire', 'revoke']) {
  test(
    'rejects a session after the server marks it ' + action,
    async ({ page }) => {
      await submitLogin(page, email)
      await expect(
        page.getByRole('heading', { name: 'Dashboard' }),
      ).toBeVisible()
      await page.goto('/workspace')
      await expect(page.getByRole('main').getByText('Amina Khan')).toBeVisible()
      execFileSync('bash', ['script/e2e', action], {
        cwd: resolve(import.meta.dirname, '../../backend'),
      })
      await page.reload()
      await expect(page).toHaveURL(/\/login$/)
      await expect(page.getByText('Amina Khan')).not.toBeVisible()
    },
  )
}

test('rejects a browser mutation without a valid CSRF token', async ({
  page,
}) => {
  await page.goto('/login')
  const result = await page.evaluate(async () => {
    const response = await fetch('/api/v1/session', { method: 'POST' })
    return { status: response.status, body: await response.json() }
  })
  expect(result).toMatchObject({
    status: 403,
    body: { error: { code: 'csrf_invalid' } },
  })
})

test('validates the login form without a mutation on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 700 })
  let submissions = 0
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      request.url().endsWith('/api/v1/session')
    )
      submissions += 1
  })
  await page.goto('/login')
  const emailField = page.getByLabel('Work email')
  const submit = page.getByRole('button', { name: 'Sign in' })
  await emailField.fill('not-an-email')
  await submit.click()
  await expect(page.getByText('Enter a valid email address.')).toBeVisible()
  await expect(page.getByText('Enter your password.')).toBeVisible()
  await expect(emailField).toBeFocused()
  await expect(submit).toBeInViewport()
  const bounds = await submit.boundingBox()
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(375)
  expect(submissions).toBe(0)
})
