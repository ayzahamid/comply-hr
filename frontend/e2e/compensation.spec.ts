import { expect, test, type Page } from '@playwright/test'
import { submitLogin } from './login.ts'

// Fixture values. The lead replaces these with the E2E seed's accounts and
// the exact results the seeded salaries produce, formatted for en-US.
const ANALYST_EMAIL = 'generalist@browser.example.test'
const COORDINATOR_EMAIL = 'coordinator@browser.example.test'

const COUNTRY = {
  code: 'PK',
  minimum: '$40,000.00',
  maximum: '$90,000.00',
  average: '$60,000.00',
}

const JOB_TITLE_IN_COUNTRY = {
  countryCode: COUNTRY.code,
  jobTitle: 'Software Engineer',
  employeeCount: '2',
  average: '$65,000.00',
}

function metric(page: Page, name: string) {
  return page.getByRole('group', { name })
}

async function openCompensation(page: Page) {
  await submitLogin(page, ANALYST_EMAIL)
  await page.getByRole('link', { name: 'Compensation' }).click()
  await expect(
    page.getByRole('heading', { name: 'Compensation', level: 1 }),
  ).toBeVisible()
}

test('reports minimum, maximum, and average salary for a country', async ({
  page,
}) => {
  await openCompensation(page)
  await page.getByLabel('Country').selectOption(COUNTRY.code)

  await expect(metric(page, 'Minimum')).toContainText(COUNTRY.minimum)
  await expect(metric(page, 'Maximum')).toContainText(COUNTRY.maximum)
  await expect(metric(page, 'Average')).toContainText(COUNTRY.average)
  await expect(page).toHaveURL(new RegExp(`country_code=${COUNTRY.code}`))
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

  await expect(metric(page, 'Employees')).toContainText(
    JOB_TITLE_IN_COUNTRY.employeeCount,
  )
  await expect(metric(page, 'Average')).toContainText(
    JOB_TITLE_IN_COUNTRY.average,
  )
  await expect(
    page.getByRole('heading', {
      name: new RegExp(`^${JOB_TITLE_IN_COUNTRY.jobTitle} in `),
    }),
  ).toBeVisible()
})

test('denies compensation analytics to an HR Coordinator', async ({ page }) => {
  await submitLogin(page, COORDINATOR_EMAIL)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Compensation' })).toHaveCount(0)

  await page.goto('/compensation')
  await expect(
    page.getByRole('heading', { name: 'Your account' }),
  ).toBeVisible()

  const response = await page.request.get('/api/v1/analytics/compensation')
  expect(response.status()).toBe(403)
  expect(await response.text()).not.toMatch(/minimum|average|median/)
})
