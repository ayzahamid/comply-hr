import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const administrator = {
  ...account,
  role: { id: 1, name: 'Organization Admin' },
  permissions: [
    'employees.read',
    'employees.create',
    'compensation.read',
    'analytics.workforce.read',
    'analytics.compensation.read',
  ],
} satisfies AuthenticatedUser

const coordinator = {
  ...account,
  permissions: ['employees.read', 'analytics.workforce.read'],
} satisfies AuthenticatedUser

const workforce = {
  total_employees: 12,
  active_employees: 10,
  countries: 2,
  departments: 3,
  by_country: [
    { country_code: 'PK', country_name: 'Pakistan', employee_count: 8 },
    { country_code: 'GB', country_name: 'United Kingdom', employee_count: 4 },
  ],
  by_department: [
    { department: { id: 5, name: 'Product' }, employee_count: 9 },
    { department: null, employee_count: 3 },
  ],
  recent_employees: [
    {
      id: 41,
      full_name: 'Sara Malik',
      job_title: { id: 1, name: 'Engineer' },
      country_name: 'Pakistan',
      created_at: '2026-11-25T09:00:00Z',
    },
  ],
  compensation: { currency: 'USD', total: '612000.00', average: '51000.00' },
}

const newOrganization = {
  total_employees: 0,
  active_employees: 0,
  countries: 0,
  departments: 0,
  by_country: [],
  by_department: [],
}

function dashboardApi(data: unknown) {
  return vi.fn(async (path: string) => {
    if (path === '/api/v1/dashboard/workforce') return json({ data })
    throw new Error('Unexpected API request: ' + path)
  })
}

function metric(name: string) {
  return within(screen.getByRole('group', { name }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('workforce dashboard', () => {
  it('opens as the home page for members with workforce analytics', async () => {
    mockApi(coordinator, dashboardApi(newOrganization))
    renderApp('/login')
    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }),
    ).toBeVisible()
  })

  it('shows headcount, distributions, recent employees, and authorized salary totals', async () => {
    mockApi(administrator, dashboardApi(workforce))
    renderApp('/dashboard')

    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }),
    ).toBeVisible()
    expect(
      within(
        screen.getByRole('navigation', { name: 'Organization navigation' }),
      ).getByRole('link', { name: 'Dashboard' }),
    ).toHaveAttribute('aria-current', 'page')
    await screen.findByRole('group', { name: 'Total employees' })
    expect(metric('Total employees').getByText('12')).toBeVisible()
    expect(metric('Active employees').getByText('10')).toBeVisible()
    expect(metric('Countries').getByText('2')).toBeVisible()
    expect(metric('Departments').getByText('3')).toBeVisible()
    expect(
      within(
        screen.getByRole('list', { name: 'Employees by country' }),
      ).getAllByRole('listitem')[0],
    ).toHaveTextContent('Pakistan8')
    expect(
      within(
        screen.getByRole('list', { name: 'Employees by department' }),
      ).getByText('No department'),
    ).toBeVisible()
    expect(
      metric('Total annual payroll').getByText('$612,000.00'),
    ).toBeVisible()
    expect(metric('Average salary').getByText('$51,000.00')).toBeVisible()
    const recent = screen.getByRole('table', {
      name: 'Recently added employees',
    })
    expect(
      within(recent).getByRole('link', { name: 'Sara Malik' }),
    ).toHaveAttribute('href', '/employees/41')
    expect(within(recent).getByText('Engineer')).toBeVisible()
  })

  it('omits sections the response leaves out and shows real zero counts for a new organization', async () => {
    mockApi(coordinator, dashboardApi(newOrganization))
    renderApp('/dashboard')

    await screen.findByRole('group', { name: 'Total employees' })
    expect(metric('Total employees').getByText('0')).toBeVisible()
    expect(metric('Active employees').getByText('0')).toBeVisible()
    expect(metric('Countries').getByText('0')).toBeVisible()
    expect(metric('Departments').getByText('0')).toBeVisible()
    expect(screen.getByText('No employees have been added yet.')).toBeVisible()
    expect(screen.queryByText(/payroll|salary/i)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Add employee' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Compensation' })).toBeNull()
  })

  it('hides the dashboard without workforce analytics permission', async () => {
    const api = dashboardApi(workforce)
    mockApi(account, api)
    renderApp('/dashboard')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
})
