import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { browserPassword, submitLogin } from './login.ts'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

const backend = resolve(import.meta.dirname, '../../backend')
const email = 'onboarding@browser.example.test'
const recovery = 'recovery@browser.example.test'
const organization = 'Beacon Browser Works'

async function mailbox(address: string) {
  const raw = await readFile(resolve(backend, 'tmp/e2e-mail', address), 'utf8')
  return raw
    .replace(/=\r?\n/g, '')
    .replace(/=([\dA-F]{2})/g, (_, hex) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
}

async function emailLink(
  address: string,
  path: '/verify-email' | '/reset-password',
) {
  let target: string | undefined
  await expect
    .poll(async () => {
      const inbox = await mailbox(address).catch(() => '')
      target = inbox
        .split(/\s|"/)
        .find((word) =>
          word.startsWith('http://127.0.0.1:5304' + path + '#token='),
        )
      return Boolean(target)
    })
    .toBe(true)
  return target!
}

function persistedRegistration() {
  return JSON.parse(
    execFileSync('bash', ['script/e2e', 'onboarding_state'], {
      cwd: backend,
      encoding: 'utf8',
    }),
  )
}

test('registers, verifies, approves and suspends an organization through the real application', async ({
  page,
  browser,
  baseURL,
}) => {
  const platform = await browser.newContext({ baseURL })
  try {
    await page.goto('/login')
    await page.getByRole('link', { name: 'Register an organization' }).click()
    await page.getByLabel('Organization name').fill(organization)
    await page.getByLabel('Industry').fill('Logistics')
    await page.getByLabel('Country').selectOption('PK')
    await page.getByLabel('Reporting currency').selectOption('EUR')
    await page.getByLabel('First name').fill('Mira')
    await page.getByLabel('Last name').fill('Khan')
    await page.getByLabel('Work email').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(browserPassword)
    await page.getByLabel('Confirm password').fill(browserPassword)
    await page.getByRole('button', { name: 'Register organization' }).click()
    await expect(
      page.getByRole('heading', { name: 'Check your inbox' }),
    ).toBeVisible()
    expect(persistedRegistration()).toEqual({
      status: 'pending',
      verified: false,
      initial_admin: true,
      role: 'Organization Admin',
      default_roles: ['HR Coordinator', 'HR Generalist', 'Organization Admin'],
    })

    await page.goto(await emailLink(email, '/verify-email'))
    await page.getByRole('button', { name: 'Verify email' }).click()
    await expect(
      page.getByRole('heading', { name: 'Awaiting approval' }),
    ).toBeVisible()
    expect(persistedRegistration()).toMatchObject({
      status: 'pending',
      verified: true,
    })
    expect((await page.request.get('/api/v1/roles')).status()).toBe(401)

    const review = await platform.newPage()
    await submitLogin(review, 'platform@browser.example.test')
    await expect(
      review.getByRole('heading', { name: 'Organizations' }),
    ).toBeVisible()
    await review
      .getByRole('textbox', { name: 'Search organizations' })
      .fill(organization)
    await review.getByRole('button', { name: 'Search' }).click()
    await review.getByRole('link', { name: organization }).click()
    await expect(
      review.getByRole('heading', { name: organization }),
    ).toBeVisible()
    await expect(review.getByText(email)).toBeVisible()
    await review.getByRole('button', { name: 'Approve organization' }).click()
    await expect(
      review.getByRole('dialog', { name: 'Approve organization' }),
    ).toBeVisible()
    await review.getByRole('button', { name: 'Confirm approval' }).click()
    await expect(review.getByText('Organization approved.')).toBeVisible()
    await expect
      .poll(async () =>
        (await mailbox(email)).includes('Your organization was approved'),
      )
      .toBe(true)

    await submitLogin(page, email)
    await expect(
      page.getByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    await expect(page.getByText('Organization Admin')).toBeVisible()
    const session = await page.request.get('/api/v1/me')
    expect((await session.json()).data.permissions).toContain('roles.manage')

    await review.getByRole('button', { name: 'Suspend organization' }).click()
    await review.getByLabel('Reason').selectOption('security_review')
    await review.getByRole('button', { name: 'Confirm suspension' }).click()
    await expect(review.getByText('Organization suspended.')).toBeVisible()
    expect((await page.request.get('/api/v1/me')).status()).toBe(401)
    await page.reload()
    await expect(page).toHaveURL(/\/login$/)
  } finally {
    await platform.close()
  }
})

test('redirects a tenant away from the platform screen and denies the platform API', async ({
  page,
}) => {
  await submitLogin(page, 'amina@browser.example.test')
  await expect(
    page.getByRole('heading', { name: 'Your account' }),
  ).toBeVisible()
  await page.goto('/platform/organizations')
  await expect(page).toHaveURL(/\/workspace$/)
  const response = await page.request.get('/api/v1/platform/organizations')
  expect(response.status()).toBe(403)
  expect(await response.json()).toMatchObject({ error: { code: 'forbidden' } })
})

test('recovers a password from the delivered link and invalidates the existing browser session', async ({
  page,
  browser,
  baseURL,
}) => {
  const signedIn = await browser.newContext({ baseURL })
  try {
    const prior = await signedIn.newPage()
    await submitLogin(prior, recovery)
    await expect(prior.getByText('Keira Khan')).toBeVisible()
    await page.goto('/login')
    await page.getByRole('link', { name: 'Forgot password?' }).click()
    await expect(
      page.getByRole('heading', { name: 'Forgot your password?' }),
    ).toBeVisible()
    await page.getByLabel('Work email').fill(recovery)
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(
      page.getByRole('heading', { name: 'Check your inbox' }),
    ).toBeVisible()

    await page.goto(await emailLink(recovery, '/reset-password'))
    const secret = 'browser-recovery-password-06'
    await page.getByLabel('New password', { exact: true }).fill(secret)
    await page.getByLabel('Confirm password').fill(secret)
    await page.getByRole('button', { name: 'Reset password' }).click()
    await expect(
      page.getByText('Password updated. Sign in with your new password.'),
    ).toBeVisible()
    expect((await prior.request.get('/api/v1/me')).status()).toBe(401)

    await submitLogin(page, recovery)
    await expect(page.getByRole('alert')).toContainText(
      'The email address or password is incorrect.',
    )
    await submitLogin(page, recovery, secret)
    await expect(page.getByText('Keira Khan')).toBeVisible()
  } finally {
    await signedIn.close()
  }
})
