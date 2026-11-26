import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test'
import type { AuthenticatedUser } from '../src/features/authentication/api.ts'

const coordinatorEmail = 'amina@browser.example.test'
const administratorEmail = 'admin@browser.example.test'
const otherAdministratorEmail = 'foreign-admin@browser.example.test'
const generalistEmail = 'generalist@browser.example.test'
const password = 'browser-test-password-04'

async function login(request: APIRequestContext, email: string) {
  const response = await request.post('/api/v1/session', {
    data: { email_address: email, password },
    headers: await csrfHeaders(request),
  })
  expect(response.status()).toBe(201)
}

async function csrfHeaders(request: APIRequestContext) {
  const response = await request.get('/api/v1/csrf')
  expect(response.ok()).toBe(true)
  const body = await response.json()
  return { 'X-CSRF-Token': body.data.csrf_token as string }
}

async function currentUser(page: Page): Promise<AuthenticatedUser> {
  const response = await page.request.get('/api/v1/me')
  expect(response.ok()).toBe(true)
  return (await response.json()).data
}

test('shows the coordinator role and denies protected role management', async ({
  page,
}) => {
  await login(page.request, coordinatorEmail)
  await page.goto('/workspace')
  const user = await currentUser(page)
  expect(user.role).toMatchObject({ name: 'HR Coordinator' })
  expect(user.permissions).toContain('employees.update_general')
  expect(user.permissions).not.toContain('compensation.read')
  await expect(page.getByRole('main').getByText('HR Coordinator')).toBeVisible()

  const rejected = await page.request.post('/api/v1/roles', {
    data: { name: 'Unexpected role', permission_keys: ['employees.read'] },
    headers: await csrfHeaders(page.request),
  })
  expect(rejected.status()).toBe(403)
  expect(await rejected.json()).toMatchObject({ error: { code: 'forbidden' } })
  await expect(
    page.getByRole('heading', { name: 'Your account' }),
  ).toBeVisible()
})

test('isolates tenant members when both administrators can read roles', async ({
  page,
  browser,
  baseURL,
}) => {
  const other = await browser.newContext({ baseURL })
  try {
    await login(page.request, administratorEmail)
    await login(other.request, otherAdministratorEmail)
    const foreign = await other.request.get('/api/v1/roles')
    expect(foreign.ok()).toBe(true)
    const [{ id }] = (await foreign.json()).data

    const response = await page.request.get('/api/v1/roles/' + id)
    expect(response.status()).toBe(404)
    expect(await response.json()).toMatchObject({
      error: { code: 'not_found' },
    })
  } finally {
    await other.close()
  }
})

test('applies and removes an override without a new login', async ({
  page,
  browser,
  baseURL,
}) => {
  const admin = await browser.newContext({ baseURL })
  try {
    await login(page.request, generalistEmail)
    await login(admin.request, administratorEmail)
    await page.goto('/workspace')
    await expect(
      page.getByRole('main').getByText('HR Generalist'),
    ).toBeVisible()
    const original = await currentUser(page)
    expect(original.permissions).toContain('compensation.read')
    const url = '/api/v1/users/' + original.id + '/permissions'
    const headers = await csrfHeaders(admin.request)

    const deny = await admin.request.patch(url, {
      data: { overrides: { 'compensation.read': 'deny' } },
      headers,
    })
    expect(deny.ok()).toBe(true)
    const changed = await currentUser(page)
    expect(changed.permissions).toContain('employees.read')
    expect(changed.permissions).not.toContain('compensation.read')
    expect(changed.permissions).not.toContain('employees.create')

    const inherit = await admin.request.patch(url, {
      data: { overrides: { 'compensation.read': 'inherit' } },
      headers,
    })
    expect(inherit.ok()).toBe(true)
    expect((await currentUser(page)).permissions).toEqual(original.permissions)
    await expect(
      page.getByRole('main').getByText('HR Generalist'),
    ).toBeVisible()
  } finally {
    await admin.close()
  }
})
