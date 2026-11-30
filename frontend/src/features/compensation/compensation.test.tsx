import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const analyst = {
  ...account,
  role: { id: 2, name: 'HR Generalist' },
  permissions: [
    'employees.read',
    'classifications.read',
    'compensation.read',
    'analytics.compensation.read',
  ],
} satisfies AuthenticatedUser

const emptyResult = {
  currency: 'USD',
  employee_count: 0,
  minimum: null,
  maximum: null,
  average: null,
  median: null,
  total: null,
  distribution: [],
  by_country: [],
  by_job_title: [],
}

const allEmployees = {
  currency: 'USD',
  employee_count: 4,
  minimum: '0.00',
  maximum: '90000.00',
  average: '45500.00',
  median: '46000.00',
  total: '182000.00',
  distribution: [
    { lower: '0.00', upper: '45000.00', count: 1 },
    { lower: '45000.00', upper: '90000.00', count: 3 },
  ],
  by_country: [
    {
      country_code: 'GB',
      country_name: 'United Kingdom',
      employee_count: 1,
      average: '90000.00',
    },
    {
      country_code: 'PK',
      country_name: 'Pakistan',
      employee_count: 3,
      average: '30666.67',
    },
  ],
  by_job_title: [
    {
      job_title: { id: 1, name: 'Engineer' },
      employee_count: 3,
      average: '60666.67',
    },
  ],
}

const pakistanEngineers = {
  ...allEmployees,
  employee_count: 2,
  minimum: '40000.00',
  maximum: '52000.00',
  average: '46000.00',
  median: '46000.00',
  total: '92000.00',
  distribution: [{ lower: '40000.00', upper: '52000.00', count: 2 }],
  by_country: [
    {
      country_code: 'PK',
      country_name: 'Pakistan',
      employee_count: 2,
      average: '46000.00',
    },
  ],
  by_job_title: [
    {
      job_title: { id: 1, name: 'Engineer' },
      employee_count: 2,
      average: '46000.00',
    },
  ],
}

function compensationApi(
  result: (query: URLSearchParams) => unknown = () => allEmployees,
) {
  return vi.fn(async (path: string) => {
    const url = new URL(path, 'http://localhost')
    if (url.pathname === '/api/v1/analytics/compensation')
      return json({ data: result(url.searchParams) })
    if (path === '/api/v1/registration_options')
      return json({
        data: {
          countries: [
            { code: 'GB', name: 'United Kingdom' },
            { code: 'PK', name: 'Pakistan' },
          ],
          currencies: ['USD', 'EUR', 'GBP', 'PKR', 'JPY'],
          default_currency: 'USD',
        },
      })
    if (path === '/api/v1/job_titles')
      return json({
        data: [
          { id: 1, name: 'Engineer', employee_count: 3 },
          { id: 2, name: 'Designer', employee_count: 1 },
        ],
      })
    if (path === '/api/v1/departments')
      return json({ data: [{ id: 5, name: 'Product', employee_count: 4 }] })
    throw new Error('Unexpected API request: ' + path)
  })
}

function analyticsQueries(api: ReturnType<typeof compensationApi>) {
  return api.mock.calls
    .map(([path]) => new URL(path, 'http://localhost'))
    .filter((url) => url.pathname === '/api/v1/analytics/compensation')
    .map((url) => url.search)
}

function metric(name: string) {
  return within(screen.getByRole('group', { name }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('compensation analytics', () => {
  it('answers country and job title questions from the selected filters', async () => {
    const api = compensationApi((query) =>
      query.get('job_title_id') ? pakistanEngineers : allEmployees,
    )
    mockApi(analyst, api)
    const { user } = renderApp('/compensation')

    expect(
      await screen.findByRole('heading', { name: 'Compensation' }),
    ).toBeVisible()
    expect(
      within(
        screen.getByRole('navigation', { name: 'Organization navigation' }),
      ).getByRole('link', { name: 'Compensation' }),
    ).toHaveAttribute('aria-current', 'page')
    expect(
      await screen.findByText(/Annual gross base salary in USD/),
    ).toBeVisible()
    expect(metric('Employees').getByText('4')).toBeVisible()
    expect(metric('Minimum').getByText('$0.00')).toBeVisible()
    expect(metric('Maximum').getByText('$90,000.00')).toBeVisible()
    expect(metric('Average').getByText('$45,500.00')).toBeVisible()
    expect(metric('Median').getByText('$46,000.00')).toBeVisible()
    expect(
      metric('Total annual payroll').getByText('$182,000.00'),
    ).toBeVisible()

    await user.selectOptions(await screen.findByLabelText('Country'), 'PK')
    await user.selectOptions(screen.getByLabelText('Job title'), '1')
    await waitFor(() =>
      expect(metric('Average').getByText('$46,000.00')).toBeVisible(),
    )
    expect(metric('Employees').getByText('2')).toBeVisible()
    expect(screen.getByText(/Engineer in Pakistan/)).toBeVisible()
    await user.selectOptions(screen.getByLabelText('Department'), '5')
    await user.selectOptions(
      screen.getByLabelText('Employment status'),
      'active',
    )
    await user.selectOptions(
      screen.getByLabelText('Employment type'),
      'full_time',
    )
    await waitFor(() =>
      expect(analyticsQueries(api).at(-1)).toBe(
        '?country_code=PK&job_title_id=1&department_id=5&employment_type=full_time&employment_status=active',
      ),
    )
    expect(analyticsQueries(api)).toContain('')
    expect(analyticsQueries(api)).toContain('?country_code=PK')
  })

  it('keeps earlier filters when several change before the page updates', async () => {
    const api = compensationApi(() => allEmployees)
    mockApi(analyst, api)
    renderApp('/compensation')
    const country = await screen.findByLabelText('Country')
    const jobTitle = await screen.findByLabelText('Job title')
    await waitFor(() => {
      expect(
        within(country).getByRole('option', { name: 'Pakistan' }),
      ).toBeTruthy()
      expect(
        within(jobTitle).getByRole('option', { name: 'Engineer' }),
      ).toBeTruthy()
    })

    act(() => {
      fireEvent.change(country, { target: { value: 'PK' } })
      fireEvent.change(jobTitle, { target: { value: '1' } })
    })

    await waitFor(() =>
      expect(analyticsQueries(api).at(-1)).toBe(
        '?country_code=PK&job_title_id=1',
      ),
    )
  })

  it('shows the distribution as bars and as a table with the same buckets', async () => {
    mockApi(analyst, compensationApi())
    renderApp('/compensation')

    const table = await screen.findByRole('table', {
      name: 'Salary distribution',
    })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.textContent)).toEqual([
      '$0.00 to under $45,000.001',
      '$45,000.00 to $90,000.003',
    ])
    expect(
      screen.getByRole('img', { name: /Histogram of 4 employees/ }),
    ).toBeVisible()
    const countries = screen.getByRole('list', {
      name: 'Highest average salary by country',
    })
    expect(within(countries).getAllByRole('listitem')[0]).toHaveTextContent(
      'United Kingdom1 employee$90,000.00',
    )
    expect(
      within(
        screen.getByRole('list', {
          name: 'Highest average salary by job title',
        }),
      ).getByText('Engineer'),
    ).toBeVisible()
  })

  it('distinguishes no matching employees from recorded zero salaries and clears filters', async () => {
    const api = compensationApi((query) =>
      query.get('country_code') ? emptyResult : allEmployees,
    )
    mockApi(analyst, api)
    const { user } = renderApp('/compensation?country_code=GB')

    expect(
      await screen.findByRole('heading', {
        name: 'No employees match these filters',
      }),
    ).toBeVisible()
    expect(screen.getByLabelText('Country')).toHaveValue('GB')
    expect(metric('Employees').getByText('0')).toBeVisible()
    expect(metric('Average').getByText('—')).toBeVisible()
    expect(
      metric('Average').getByText('No salaries in this selection'),
    ).toBeVisible()
    expect(screen.queryByRole('table', { name: 'Salary distribution' })).toBe(
      null,
    )

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await metric('Minimum').findByText('$0.00')).toBeVisible()
    expect(screen.getByLabelText('Country')).toHaveValue('')
    expect(analyticsQueries(api).at(-1)).toBe('')
  })

  it('formats money in the returned currency, including zero-decimal currencies', async () => {
    mockApi(
      analyst,
      compensationApi(() => ({
        ...pakistanEngineers,
        currency: 'JPY',
        minimum: '8500000',
        distribution: [],
      })),
    )
    renderApp('/compensation')
    await screen.findByRole('group', { name: 'Minimum' })
    expect(metric('Minimum').getByText('¥8,500,000')).toBeVisible()
    expect(screen.getByText(/Annual gross base salary in JPY/)).toBeVisible()
  })

  it('omits classification filters the user cannot read', async () => {
    const api = compensationApi()
    mockApi(
      {
        ...analyst,
        permissions: [
          'employees.read',
          'compensation.read',
          'analytics.compensation.read',
        ],
      },
      api,
    )
    renderApp('/compensation')
    expect(await screen.findByLabelText('Country')).toBeVisible()
    expect(screen.queryByLabelText('Job title')).toBeNull()
    expect(screen.queryByLabelText('Department')).toBeNull()
    expect(
      api.mock.calls.some(([path]) =>
        /job_titles|departments/.test(String(path)),
      ),
    ).toBe(false)
  })

  it('hides compensation without analytics compensation permission', async () => {
    const api = compensationApi()
    mockApi(account, api)
    renderApp('/compensation')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Compensation' })).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
})
