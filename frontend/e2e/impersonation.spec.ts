import { expect, test, type Page } from '@playwright/test'
import { signInAs } from './sessions.ts'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

const admin = 'admin@browser.example.test'
const platform = 'platform@browser.example.test'
const password = 'browser-test-password-04'

async function csrf(page: Page) {
  const response = await page.request.get('/api/v1/csrf')
  return { 'X-CSRF-Token': (await response.json()).data.csrf_token as string }
}

// Harbor Works starts each run with an empty directory, so the journey adds the salaried record it looks for.
async function addSalariedEmployee(page: Page, run: string) {
  const title = await page.request.post('/api/v1/job_titles', {
    data: { name: `View-as analyst ${run}` },
    headers: await csrf(page),
  })
  expect(title.status()).toBe(201)
  const employee = await page.request.post('/api/v1/employees', {
    data: {
      employee_code: `VIEW-${run}`,
      first_name: 'Iris',
      last_name: `Vale ${run}`,
      country_code: 'PK',
      employment_type: 'full_time',
      job_title_id: (await title.json()).data.id,
      annual_gross_base_salary: '98765.00',
    },
    headers: await csrf(page),
  })
  expect(employee.status()).toBe(201)
  return (await employee.json()).data as { id: number; full_name: string }
}

test('views Harbor Works as the HR Generalist without salaries or writes, then exits', async ({
  page,
  browser,
  baseURL,
}) => {
  const run = Date.now().toString(36).toUpperCase()
  const adminContext = await browser.newContext({ baseURL })
  let employee: { id: number; full_name: string }
  try {
    const adminPage = await adminContext.newPage()
    await signInAs(adminPage, admin)
    employee = await addSalariedEmployee(adminPage, run)
  } finally {
    await adminContext.close()
  }

  await signInAs(page, platform, '/platform/organizations')
  const organizations = await page.request.get(
    '/api/v1/platform/organizations?q=Harbor%20Works',
  )
  const harbor = (await organizations.json()).data.find(
    (organization: { name: string }) => organization.name === 'Harbor Works',
  ) as { id: number }
  await page.goto(`/platform/organizations/${harbor.id}`)

  await page
    .getByRole('table', { name: 'Team members' })
    .getByRole('button', { name: 'View as Noor Khan' })
    .click()
  const dialog = page.getByRole('dialog', { name: 'View as Noor Khan' })
  await expect(dialog).toContainText('read-only')
  await expect(dialog).toContainText('15 minutes')
  await dialog.getByLabel('Reason').selectOption('support_request')
  await dialog.getByLabel('Your password').fill(password)
  await dialog.getByRole('button', { name: 'Start' }).click()

  const banner = page.getByRole('region', { name: 'View as' })
  await expect(banner).toContainText(
    /Viewing as Noor Khan \(HR Generalist\) at Harbor Works · read-only · ends \d{2}:\d{2}/,
  )
  await expect(page).toHaveURL(/\/dashboard$/)
  const navigation = page.getByRole('navigation', {
    name: 'Organization navigation',
  })
  await expect(
    navigation.getByRole('link', { name: 'Compensation' }),
  ).toHaveCount(0)

  await navigation.getByRole('link', { name: 'Employees' }).click()
  await page
    .getByRole('textbox', { name: 'Search employees' })
    .fill(`VIEW-${run}`)
  const table = page.getByRole('table', { name: 'Employees' })
  await expect(
    table.getByRole('link', { name: employee.full_name }),
  ).toBeVisible()
  await expect(table.getByRole('columnheader', { name: /Salary/ })).toHaveCount(
    0,
  )
  await expect(table).not.toContainText('98,765')
  await expect(page.getByRole('link', { name: 'Add employee' })).toHaveCount(0)

  const write = await page.request.patch(`/api/v1/employees/${employee.id}`, {
    data: { first_name: 'Changed' },
    headers: await csrf(page),
  })
  expect(write.status()).toBe(403)
  expect(await write.json()).toMatchObject({
    error: { code: 'impersonation_read_only' },
  })
  const detail = await page.request.get(`/api/v1/employees/${employee.id}`)
  expect((await detail.json()).data).toMatchObject({ first_name: 'Iris' })
  expect((await detail.json()).data).not.toHaveProperty(
    'annual_gross_base_salary',
  )
  await page.reload()
  await expect(banner).toBeVisible()

  await banner.getByRole('button', { name: 'Exit' }).click()
  await expect(page).toHaveURL(
    new RegExp(`/platform/organizations/${harbor.id}$`),
  )
  await expect(
    page.getByRole('heading', { name: 'Harbor Works', level: 1 }),
  ).toBeVisible()
  await expect(banner).toHaveCount(0)
  const me = await page.request.get('/api/v1/me')
  expect((await me.json()).data).toMatchObject({
    account_scope: 'platform',
    impersonation: null,
  })
})
