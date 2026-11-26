import { expect, test, type Page } from '@playwright/test'
import { signInAs } from './sessions.ts'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

// The seed in backend/script/e2e_fixtures.rb empties the Harbor Works directory and classifications on every
// run, so these journeys assert only on the records they create. Each test uses its own job title to stay
// independent of the others.
const admin = 'admin@browser.example.test'
const coordinator = 'amina@browser.example.test'

type Kind = 'departments' | 'job_titles'
type EmployeeInput = {
  employee_code: string
  first_name: string
  last_name: string
  country_code: string
  job_title_id: number
  annual_gross_base_salary: string
}

async function signInAsAdmin(page: Page) {
  await signInAs(page, admin)
}

async function csrf(page: Page) {
  const response = await page.request.get('/api/v1/csrf')
  return { 'X-CSRF-Token': (await response.json()).data.csrf_token as string }
}

async function createClassification(page: Page, kind: Kind, name: string) {
  const response = await page.request.post('/api/v1/' + kind, {
    data: { name },
    headers: await csrf(page),
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

async function createEmployee(page: Page, employee: EmployeeInput) {
  const response = await page.request.post('/api/v1/employees', {
    data: { employment_type: 'full_time', ...employee },
    headers: await csrf(page),
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

async function openFromNavigation(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: 'Organization navigation' })
    .getByRole('link', { name })
    .click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

test('manages departments and job titles and explains one that is still in use', async ({
  page,
}) => {
  await signInAsAdmin(page)
  await openFromNavigation(page, 'Classifications')

  const departments = page.getByRole('region', { name: 'Departments' })
  await departments.getByLabel('New department name').fill('Operations')
  await departments.getByRole('button', { name: 'Add department' }).click()
  await expect(departments.getByText('Department added.')).toBeVisible()
  await expect(
    departments.getByRole('row', { name: /Operations/ }),
  ).toContainText('0')

  await departments.getByLabel('New department name').fill('operations')
  await departments.getByRole('button', { name: 'Add department' }).click()
  await expect(departments.getByLabel('New department name')).toHaveAttribute(
    'aria-invalid',
    'true',
  )

  const titles = page.getByRole('region', { name: 'Job titles' })
  await titles.getByLabel('New job title name').fill('Analyst')
  await titles.getByRole('button', { name: 'Add job title' }).click()
  await expect(titles.getByText('Job title added.')).toBeVisible()
  await titles.getByRole('button', { name: 'Rename Analyst' }).click()
  const rename = page.getByRole('dialog', { name: 'Rename job title' })
  await rename.getByLabel('Job title name').fill('Senior Analyst')
  await rename.getByRole('button', { name: 'Save name' }).click()
  await expect(titles.getByText('Job title renamed.')).toBeVisible()
  await expect(
    titles.getByRole('row', { name: /Senior Analyst/ }),
  ).toBeVisible()

  const listed = (await (await page.request.get('/api/v1/job_titles')).json())
    .data as { id: number; name: string }[]
  await createEmployee(page, {
    employee_code: 'E2E-CLS-01',
    first_name: 'Rania',
    last_name: 'Classified',
    country_code: 'PK',
    job_title_id: listed.find((title) => title.name === 'Senior Analyst')!.id,
    annual_gross_base_salary: '50000.00',
  })
  await page.reload()
  await expect(
    titles.getByRole('row', { name: /Senior Analyst/ }),
  ).toContainText('1')

  await titles.getByRole('button', { name: 'Delete Senior Analyst' }).click()
  const blocked = page.getByRole('dialog', { name: 'Delete job title' })
  await blocked.getByRole('button', { name: 'Delete job title' }).click()
  await expect(
    blocked.getByText(
      'Senior Analyst is still assigned to employees. Move them to another job title before deleting it.',
    ),
  ).toBeVisible()
  await blocked.getByRole('button', { name: 'Cancel' }).click()
  await expect(blocked).toHaveCount(0)

  await departments.getByRole('button', { name: 'Delete Operations' }).click()
  await page
    .getByRole('dialog', { name: 'Delete department' })
    .getByRole('button', { name: 'Delete department' })
    .click()
  await expect(departments.getByText('Department deleted.')).toBeVisible()
  await expect(departments.getByText('No departments yet.')).toBeVisible()
})

test('creates, views, edits, updates salary for and deletes an employee', async ({
  page,
}) => {
  await signInAsAdmin(page)
  await createClassification(page, 'job_titles', 'Engineer')
  await createClassification(page, 'departments', 'Platform')
  await openFromNavigation(page, 'Employees')

  await page.getByRole('link', { name: 'Add employee' }).click()
  await expect(
    page.getByRole('heading', { name: 'Add employee', level: 1 }),
  ).toBeVisible()
  const salary = page.getByLabel('Annual gross base salary')
  await expect(salary).toHaveAccessibleDescription(/USD/)
  await page.getByRole('button', { name: 'Create employee' }).click()
  await expect(
    page.getByText('Enter the annual gross base salary.'),
  ).toBeVisible()

  await page.getByLabel('Employee code').fill('e2e-new-01')
  await page.getByLabel('First name').fill('Layla')
  await page.getByLabel('Last name').fill('Browser')
  await page.getByLabel('Work email').fill('layla@browser.example.test')
  await page.getByLabel('Country').selectOption('PK')
  await page.getByLabel('Job title').selectOption({ label: 'Engineer' })
  await page.getByLabel('Department').selectOption({ label: 'Platform' })
  await page.getByLabel('Employment type').selectOption('full_time')
  await page.getByLabel('Hire date').fill('2025-03-01')
  await salary.fill('85000.555')
  await page.getByRole('button', { name: 'Create employee' }).click()
  await expect(
    page.getByText('Enter an amount with up to 2 decimal places.'),
  ).toBeVisible()
  await salary.fill('85000.50')
  await page.getByRole('button', { name: 'Create employee' }).click()

  await expect(
    page.getByRole('heading', { name: 'Layla Browser', level: 1 }),
  ).toBeVisible()
  await expect(page.getByText('Employee added.')).toBeVisible()
  await expect(page.getByText('E2E-NEW-01')).toBeVisible()
  const compensation = page.getByRole('region', { name: 'Compensation' })
  await expect(compensation).toContainText('$85,000.50')

  await page.getByRole('button', { name: 'Edit details' }).click()
  const form = page.getByRole('form', { name: 'Edit details' })
  await expect(form.getByLabel('Annual gross base salary')).toHaveCount(0)
  await form.getByLabel('Last name').fill('Edited')
  await form.getByLabel('Employment status').selectOption('inactive')
  await form.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Employee details saved.')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Layla Edited', level: 1 }),
  ).toBeVisible()
  await expect(page.getByText('Inactive').first()).toBeVisible()

  await compensation.getByRole('button', { name: 'Update salary' }).click()
  const dialog = page.getByRole('dialog', { name: 'Update salary' })
  await dialog.getByLabel('Annual gross base salary').fill('90000')
  await dialog.getByRole('button', { name: 'Save salary' }).click()
  await expect(page.getByText('Salary updated.')).toBeVisible()
  await expect(compensation).toContainText('$90,000.00')

  await page.getByRole('button', { name: 'Delete employee' }).click()
  const confirmation = page.getByRole('dialog', { name: 'Delete employee' })
  await expect(confirmation).toContainText('Layla Edited (E2E-NEW-01)')
  await confirmation.getByRole('button', { name: 'Delete employee' }).click()
  await expect(page).toHaveURL(/\/employees$/)
  await expect(page.getByText('Layla Edited was deleted.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Search employees' }).fill('E2E-NEW')
  await page.getByRole('button', { name: 'Search' }).click()
  await expect(page.getByText('No employees match these filters')).toBeVisible()
})

test('searches, filters by country and job title, sorts and paginates', async ({
  page,
}) => {
  await signInAsAdmin(page)
  const titleId = await createClassification(page, 'job_titles', 'Pager')
  for (let index = 1; index <= 26; index += 1) {
    const number = String(index).padStart(2, '0')
    await createEmployee(page, {
      employee_code: `E2E-PG-${number}`,
      first_name: 'Paged',
      last_name: `Person ${number}`,
      country_code: 'PK',
      job_title_id: titleId,
      annual_gross_base_salary: String(40000 + index * 1000),
    })
  }
  await createEmployee(page, {
    employee_code: 'E2E-GB-01',
    first_name: 'Gwen',
    last_name: 'Abroad',
    country_code: 'GB',
    job_title_id: titleId,
    annual_gross_base_salary: '99000.00',
  })
  await openFromNavigation(page, 'Employees')

  await page.getByLabel('Job title').selectOption({ label: 'Pager' })
  await expect(page).toHaveURL(new RegExp(`job_title_id=${titleId}`))
  await expect(page.getByText('Page 1 of 2 · 27 employees')).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.getByText('Page 2 of 2 · 27 employees')).toBeVisible()
  await expect(page).toHaveURL(/page=2/)

  await page.getByLabel('Country').selectOption('GB')
  await expect(page).not.toHaveURL(/page=/)
  const table = page.getByRole('table', { name: 'Employees' })
  await expect(table.getByRole('link', { name: 'Gwen Abroad' })).toBeVisible()
  await expect(page.getByText('1 employee', { exact: true })).toBeVisible()

  await page.getByLabel('Country').selectOption('')
  await expect(page.getByText('Page 1 of 2 · 27 employees')).toBeVisible()
  await table.getByRole('button', { name: 'Salary' }).click()
  await expect(page).toHaveURL(/sort=salary&direction=asc/)
  await table.getByRole('button', { name: 'Salary' }).click()
  await expect(page).toHaveURL(/sort=salary&direction=desc/)
  await expect(table.getByRole('row').nth(1)).toContainText('Gwen Abroad')

  await page
    .getByRole('textbox', { name: 'Search employees' })
    .fill('E2E-PG-07')
  await page.getByRole('button', { name: 'Search' }).click()
  await expect(
    table.getByRole('link', { name: 'Paged Person 07' }),
  ).toBeVisible()
  await expect(table.getByRole('row')).toHaveCount(2)
  expect(page.url()).not.toContain('E2E-PG')

  // A shared link carries facets and sorting but never the free-text search.
  await page.goto(page.url())
  await expect(page.getByLabel('Job title')).toHaveValue(String(titleId))
  await expect(
    page.getByRole('textbox', { name: 'Search employees' }),
  ).toHaveValue('')
  await expect(page.getByText('Page 1 of 2 · 27 employees')).toBeVisible()
})

test('shows a coordinator the directory and details without any salary data', async ({
  page,
  browser,
  baseURL,
}) => {
  await signInAsAdmin(page)
  const titleId = await createClassification(page, 'job_titles', 'Coordinated')
  const id = await createEmployee(page, {
    employee_code: 'E2E-CO-01',
    first_name: 'Salma',
    last_name: 'Private',
    country_code: 'PK',
    job_title_id: titleId,
    annual_gross_base_salary: '123456.78',
  })

  const context = await browser.newContext({ baseURL })
  try {
    const member = await context.newPage()
    await signInAs(member, coordinator)
    const navigation = member.getByRole('navigation', {
      name: 'Organization navigation',
    })
    await expect(
      navigation.getByRole('link', { name: 'Classifications' }),
    ).toHaveCount(0)
    await openFromNavigation(member, 'Employees')
    await expect(
      member.getByRole('link', { name: 'Add employee' }),
    ).toHaveCount(0)
    await member.getByLabel('Job title').selectOption({ label: 'Coordinated' })
    const table = member.getByRole('table', { name: 'Employees' })
    await expect(
      table.getByRole('link', { name: 'Salma Private' }),
    ).toBeVisible()
    await expect(
      table.getByRole('columnheader', { name: /Salary/ }),
    ).toHaveCount(0)
    await expect(member.getByText(/123,456/)).toHaveCount(0)

    await table.getByRole('link', { name: 'Salma Private' }).click()
    await expect(
      member.getByRole('heading', { name: 'Salma Private', level: 1 }),
    ).toBeVisible()
    await expect(
      member.getByRole('region', { name: 'Compensation' }),
    ).toHaveCount(0)
    await expect(member.getByText(/salary/i)).toHaveCount(0)
    await expect(
      member.getByRole('button', { name: 'Delete employee' }),
    ).toHaveCount(0)

    const detail = await (
      await member.request.get('/api/v1/employees/' + String(id))
    ).json()
    expect(detail.data).not.toHaveProperty('annual_gross_base_salary')
    expect(detail.data).not.toHaveProperty('currency')
    const list = await member.request.get('/api/v1/employees?sort=salary')
    expect(list.status()).toBe(403)
    await member.goto('/employees/new')
    await expect(member).toHaveURL(/\/workspace$/)
  } finally {
    await context.close()
  }
})

test('keeps the directory and classifications within the viewport on desktop and mobile', async ({
  page,
}) => {
  // Cedar Works has fixture employees and classifications, so every table renders rows.
  await signInAs(page, 'foreign-admin@browser.example.test')
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['/employees', '/classifications']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect
        .poll(() =>
          page.evaluate<number>(
            'document.documentElement.scrollWidth - window.innerWidth',
          ),
        )
        .toBe(0)
    }
  }
})
