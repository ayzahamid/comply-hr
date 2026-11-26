import { expect, test, type Cookie, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { submitLogin } from './login.ts'
import { backend, emailLink } from './mail.ts'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

const admin = 'admin@browser.example.test'
const invitee = 'invitee@browser.example.test'
const inviteePassword = 'browser-invitee-password-07'

function fixture(...args: string[]) {
  return execFileSync('bash', ['script/e2e', ...args], {
    cwd: backend,
    encoding: 'utf8',
  }).trim()
}

async function invite(page: Page, address: string, role: string) {
  await page.getByRole('button', { name: 'Invite member' }).click()
  const dialog = page.getByRole('dialog', { name: 'Invite member' })
  await dialog.getByLabel('Work email').fill(address)
  await dialog.getByLabel('Role').selectOption({ label: role })
  await dialog.getByRole('button', { name: 'Send invitation' }).click()
  await expect(page.getByText(`Invitation sent to ${address}.`)).toBeVisible()
}

// Reusing one administrator session keeps the suite under the real per-IP sign-in limit.
let adminCookies: Cookie[] | undefined

async function signInAsAdmin(page: Page) {
  if (adminCookies) {
    await page.context().addCookies(adminCookies)
    await page.goto('/workspace')
  } else {
    await submitLogin(page, admin)
  }
  await expect(
    page.getByRole('heading', { name: 'Your account' }),
  ).toBeVisible()
  adminCookies ??= (await page.context().storageState()).cookies
}

async function openTeam(page: Page) {
  await signInAsAdmin(page)
  await page
    .getByRole('navigation', { name: 'Organization navigation' })
    .getByRole('link', { name: 'Team' })
    .click()
  await expect(page.getByRole('heading', { name: 'Team' })).toBeVisible()
}

async function csrf(page: Page) {
  const response = await page.request.get('/api/v1/csrf')
  return { 'X-CSRF-Token': (await response.json()).data.csrf_token as string }
}

test('invites an HR Generalist who accepts in a separate browser and signs in with that role', async ({
  page,
  browser,
  baseURL,
}) => {
  await openTeam(page)
  await invite(page, invitee, 'HR Generalist')
  const outstanding = page.getByRole('table', {
    name: 'Outstanding invitations',
  })
  await expect(outstanding.getByText(invitee)).toBeVisible()

  const recipient = await browser.newContext({ baseURL })
  try {
    const join = await recipient.newPage()
    await join.goto(await emailLink(invitee, '/accept-invitation'))
    await expect(
      join.getByRole('heading', { name: 'Join Harbor Works' }),
    ).toBeVisible()
    await expect(join).toHaveURL(/\/accept-invitation$/)
    await expect(join.getByText(invitee)).toBeVisible()
    await join.getByLabel('First name').fill('Sara')
    await join.getByLabel('Last name').fill('Ali')
    await join.getByLabel('Password', { exact: true }).fill(inviteePassword)
    await join.getByLabel('Confirm password').fill(inviteePassword)
    await join.getByRole('button', { name: 'Create account' }).click()
    await expect(
      join.getByText('Your account is ready. Sign in with your new password.'),
    ).toBeVisible()
    expect((await join.request.get('/api/v1/me')).status()).toBe(401)

    await submitLogin(join, invitee, inviteePassword)
    await expect(
      join.getByRole('main').getByText('HR Generalist'),
    ).toBeVisible()
    const me = (await (await join.request.get('/api/v1/me')).json()).data
    expect(me.permissions).toContain('compensation.read')
    expect(me.permissions).not.toContain('users.read')
    await expect(join.getByRole('link', { name: 'Team' })).toHaveCount(0)
  } finally {
    await recipient.close()
  }

  await page.reload()
  await expect(
    page
      .getByRole('table', { name: 'Team members' })
      .getByRole('link', { name: 'Sara Ali' }),
  ).toBeVisible()
  await expect(page.getByText('No outstanding invitations.')).toBeVisible()
})

test('does not create accounts from revoked or expired invitation links', async ({
  page,
}) => {
  await openTeam(page)
  await invite(page, 'revoked-invitee@browser.example.test', 'HR Coordinator')
  const revokedLink = await emailLink(
    'revoked-invitee@browser.example.test',
    '/accept-invitation',
  )
  await page
    .getByRole('button', {
      name: 'Revoke invitation to revoked-invitee@browser.example.test',
    })
    .click()
  await page
    .getByRole('dialog', { name: 'Revoke invitation' })
    .getByRole('button', { name: 'Revoke invitation' })
    .click()
  await expect(
    page.getByText(
      'Invitation to revoked-invitee@browser.example.test revoked.',
    ),
  ).toBeVisible()

  await invite(page, 'expired-invitee@browser.example.test', 'HR Coordinator')
  const expiredLink = await emailLink(
    'expired-invitee@browser.example.test',
    '/accept-invitation',
  )
  fixture('expire_invitation', 'expired-invitee@browser.example.test')

  for (const [link, address] of [
    [revokedLink, 'revoked-invitee@browser.example.test'],
    [expiredLink, 'expired-invitee@browser.example.test'],
  ]) {
    await page.goto(link)
    await expect(
      page.getByText('This invitation link is invalid or has expired.'),
    ).toBeVisible()
    expect(JSON.parse(fixture('invitation_state', address))).toMatchObject({
      account: false,
    })
  }
})

test('ends an existing member session on deactivation and requires a fresh sign-in after reactivation', async ({
  page,
  browser,
  baseURL,
}) => {
  const memberContext = await browser.newContext({ baseURL })
  try {
    const member = await memberContext.newPage()
    await submitLogin(member, 'generalist@browser.example.test')
    await expect(
      member.getByRole('heading', { name: 'Your account' }),
    ).toBeVisible()

    await openTeam(page)
    await page.getByRole('textbox', { name: 'Search members' }).fill('Noor')
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByRole('link', { name: 'Noor Khan' }).click()
    await page.getByRole('button', { name: 'Deactivate account' }).click()
    await page.getByRole('button', { name: 'Confirm deactivation' }).click()
    await expect(page.getByText('Account deactivated.')).toBeVisible()

    expect((await member.request.get('/api/v1/me')).status()).toBe(401)
    await member.reload()
    await expect(member).toHaveURL(/\/login$/)

    await page.getByRole('button', { name: 'Reactivate account' }).click()
    await page.getByRole('button', { name: 'Confirm reactivation' }).click()
    await expect(page.getByText('Account reactivated.')).toBeVisible()
    expect((await member.request.get('/api/v1/me')).status()).toBe(401)
    await submitLogin(member, 'generalist@browser.example.test')
    await expect(
      member.getByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
  } finally {
    await memberContext.close()
  }
})

test('denies team administration to HR users and hides foreign tenant members', async ({
  page,
  browser,
  baseURL,
}) => {
  await submitLogin(page, 'amina@browser.example.test')
  await expect(
    page.getByRole('heading', { name: 'Your account' }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Team' })).toHaveCount(0)
  await page.goto('/team')
  await expect(page).toHaveURL(/\/workspace$/)
  expect((await page.request.get('/api/v1/users')).status()).toBe(403)
  const invitation = await page.request.post('/api/v1/invitations', {
    data: { email_address: 'blocked@browser.example.test', role_id: 1 },
    headers: await csrf(page),
  })
  expect(invitation.status()).toBe(403)

  const foreignId = fixture('user_id', 'foreign-admin@browser.example.test')
  const administrator = await browser.newContext({ baseURL })
  try {
    const adminPage = await administrator.newPage()
    await signInAsAdmin(adminPage)
    expect(
      (await adminPage.request.get('/api/v1/users/' + foreignId)).status(),
    ).toBe(404)
    const change = await adminPage.request.patch('/api/v1/users/' + foreignId, {
      data: { status: 'inactive' },
      headers: await csrf(adminPage),
    })
    expect(change.status()).toBe(404)
    const search = await adminPage.request.get('/api/v1/users?q=Uma')
    expect((await search.json()).data).toEqual([])
  } finally {
    await administrator.close()
  }
})

async function permissionsOf(page: Page) {
  const response = await page.request.get('/api/v1/me')
  expect(response.ok()).toBe(true)
  return (await response.json()).data.permissions as string[]
}

async function openMember(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: 'Organization navigation' })
    .getByRole('link', { name: 'Team' })
    .click()
  await page.getByRole('textbox', { name: 'Search members' }).fill(name)
  await page.getByRole('button', { name: 'Search' }).click()
  await page.getByRole('link', { name }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}

test('creates a custom role, assigns it, and applies its grants on the next request', async ({
  page,
  browser,
  baseURL,
}) => {
  const memberContext = await browser.newContext({ baseURL })
  try {
    const member = await memberContext.newPage()
    await submitLogin(member, 'generalist@browser.example.test')
    await expect(
      member.getByRole('heading', { name: 'Your account' }),
    ).toBeVisible()

    await signInAsAdmin(page)
    await page.getByRole('link', { name: 'Roles' }).click()
    await page.getByRole('link', { name: 'Create role' }).click()
    await page.getByLabel('Role name').fill('Browser reviewer')
    await page.getByRole('checkbox', { name: /View compensation/ }).check()
    await expect(
      page.getByRole('checkbox', { name: /View employees/ }),
    ).toBeChecked()
    await page.getByRole('button', { name: 'Create role' }).click()
    await expect(page.getByText('Role created.')).toBeVisible()

    await openMember(page, 'Noor Khan')
    await page
      .getByLabel('Assigned role')
      .selectOption({ label: 'Browser reviewer' })
    await page.getByRole('button', { name: 'Save role' }).click()
    await expect(page.getByText('Role updated.')).toBeVisible()
    expect((await permissionsOf(member)).sort()).toEqual([
      'compensation.read',
      'employees.read',
    ])

    await page.getByRole('link', { name: 'Roles' }).click()
    await page.getByRole('link', { name: 'Browser reviewer' }).click()
    await page.getByRole('checkbox', { name: /View compensation/ }).uncheck()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Role saved.')).toBeVisible()
    expect(await permissionsOf(member)).toEqual(['employees.read'])

    await openMember(page, 'Noor Khan')
    await page
      .getByLabel('Assigned role')
      .selectOption({ label: 'HR Generalist' })
    await page.getByRole('button', { name: 'Save role' }).click()
    await expect(page.getByText('Role updated.')).toBeVisible()
    expect(await permissionsOf(member)).toContain('compensation.update')
  } finally {
    await memberContext.close()
  }
})

test('denies and restores an individual permission through the real backend', async ({
  page,
  browser,
  baseURL,
}) => {
  const memberContext = await browser.newContext({ baseURL })
  try {
    const member = await memberContext.newPage()
    await submitLogin(member, 'amina@browser.example.test')
    await expect(
      member.getByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    const original = await permissionsOf(member)
    expect(original).toContain('employees.update_general')

    await signInAsAdmin(page)
    await openMember(page, 'Amina Khan')
    const section = page.getByRole('region', { name: 'Individual permissions' })
    await section.getByLabel('View employees override').selectOption('deny')
    await section.getByRole('button', { name: 'Save permissions' }).click()
    await expect(page.getByText('Permissions saved.')).toBeVisible()
    await expect(
      section
        .getByRole('row', { name: /Edit employee details/ })
        .getByText('Denied'),
    ).toBeVisible()
    const denied = await permissionsOf(member)
    expect(denied).not.toContain('employees.read')
    expect(denied).not.toContain('employees.update_general')

    await section.getByLabel('View employees override').selectOption('inherit')
    await section.getByRole('button', { name: 'Save permissions' }).click()
    await expect(page.getByText('Permissions saved.')).toBeVisible()
    expect(await permissionsOf(member)).toEqual(original)
  } finally {
    await memberContext.close()
  }
})
