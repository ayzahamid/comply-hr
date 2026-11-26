import { expect, test, type Cookie, type Page } from '@playwright/test'
import { submitLogin } from './login.ts'

// Values come from the Cedar Works analytics fixture in backend/script/e2e_fixtures.rb.
const ANALYST_EMAIL = 'foreign-admin@browser.example.test'
const COORDINATOR_EMAIL = 'foreign-coordinator@browser.example.test'

// Pakistan: 45,000.00, 50,000.00, 60,000.00, 68,500.50, and 70,000.00 across every employment status.
const COUNTRY = {
  code: 'PK',
  employeeCount: '5',
  minimum: '$45,000.00',
  maximum: '$70,000.00',
  average: '$58,700.10',
}

// Software Engineers in Pakistan: 60,000.00, 68,500.50, and 70,000.00.
const JOB_TITLE_IN_COUNTRY = {
  countryCode: COUNTRY.code,
  jobTitle: 'Software Engineer',
  heading: 'Software Engineer in Pakistan',
  employeeCount: '3',
  average: '$66,166.83',
}

// Reusing one session per account keeps the suite under the real per-IP sign-in limit.
const sessions = new Map<string, Cookie[]>()

async function signIn(page: Page, address: string) {
  const cookies = sessions.get(address)
  if (cookies) {
    await page.context().addCookies(cookies)
    await page.goto('/workspace')
  } else {
    await submitLogin(page, address)
  }
  await expect(
    page.getByRole('heading', { name: 'Your account' }),
  ).toBeVisible()
  if (!cookies)
    sessions.set(address, (await page.context().storageState()).cookies)
}

function navigation(page: Page) {
  return page.getByRole('navigation', { name: 'Organization navigation' })
}

function metric(page: Page, name: string) {
  return page.getByRole('group', { name, exact: true })
}

async function openCompensation(page: Page) {
  await signIn(page, ANALYST_EMAIL)
  await navigation(page).getByRole('link', { name: 'Compensation' }).click()
  await expect(
    page.getByRole('heading', { name: 'Compensation', level: 1 }),
  ).toBeVisible()
  await expect(page.getByText(/Annual gross base salary in USD/)).toBeVisible()
}

test('reports minimum, maximum, and average salary for a country', async ({
  page,
}) => {
  await openCompensation(page)
  await page.getByLabel('Country').selectOption(COUNTRY.code)

  await expect(page).toHaveURL(new RegExp(`country_code=${COUNTRY.code}`))
  await expect(metric(page, 'Employees')).toContainText(COUNTRY.employeeCount)
  await expect(metric(page, 'Minimum')).toContainText(COUNTRY.minimum)
  await expect(metric(page, 'Maximum')).toContainText(COUNTRY.maximum)
  await expect(metric(page, 'Average')).toContainText(COUNTRY.average)
})

test('reports the average salary for a job title within a country', async ({
  page,
}) => {
  await openCompensation(page)
  await page
    .getByLabel('Country')
    .selectOption(JOB_TITLE_IN_COUNTRY.countryCode)
  await page
    .getByLabel('Job title')
    .selectOption({ label: JOB_TITLE_IN_COUNTRY.jobTitle })

  await expect(
    page.getByRole('heading', { name: JOB_TITLE_IN_COUNTRY.heading }),
  ).toBeVisible()
  await expect(metric(page, 'Employees')).toContainText(
    JOB_TITLE_IN_COUNTRY.employeeCount,
  )
  await expect(metric(page, 'Average')).toContainText(
    JOB_TITLE_IN_COUNTRY.average,
  )
})

test('denies compensation analytics to an HR Coordinator', async ({ page }) => {
  await signIn(page, COORDINATOR_EMAIL)
  await expect(
    navigation(page).getByRole('link', { name: 'Dashboard' }),
  ).toBeVisible()
  await expect(
    navigation(page).getByRole('link', { name: 'Compensation' }),
  ).toHaveCount(0)

  await page.goto('/compensation')
  await expect(
    page.getByRole('heading', { name: 'Your account' }),
  ).toBeVisible()

  const response = await page.request.get('/api/v1/analytics/compensation')
  expect(response.status()).toBe(403)
  expect(await response.text()).not.toMatch(/minimum|average|median|total/)
})
