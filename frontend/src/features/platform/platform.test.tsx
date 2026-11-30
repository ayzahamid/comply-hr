import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const reviewer = {
  ...account,
  account_scope: 'platform',
  organization: null,
  role: null,
  permissions: [],
  platform_permissions: [
    'platform.organizations.read',
    'platform.organizations.review',
    'platform.organizations.manage_status',
    'platform.users.read',
  ],
} satisfies AuthenticatedUser

const organization = {
  id: 12,
  name: 'Beacon Works',
  country_code: 'PK',
  country_name: 'Pakistan',
  industry: 'Logistics',
  reporting_currency: 'USD',
  status: 'active',
  created_at: '2026-11-26T08:00:00Z',
  status_changed_at: null,
  initial_admin: null,
  approval_ready: false,
  lifecycle_reasons: {},
  team_count: 3,
  employee_count: 10000,
}

const overview = {
  organizations: { total: 7, pending: 2, active: 4, rejected: 0, suspended: 1 },
  members: 18,
  employees: 10250,
}

const member = {
  id: 41,
  first_name: 'Noor',
  last_name: 'Khan',
  email_address: 'noor@example.test',
  role: { id: 2, name: 'HR Generalist' },
  status: 'active',
  verified: true,
  created_at: '2026-11-20T08:00:00Z',
}

function platformApi() {
  return vi.fn(async (path: string) => {
    const { pathname } = new URL(path, 'http://localhost')
    if (pathname === '/api/v1/platform/overview')
      return json({ data: overview })
    if (pathname === '/api/v1/platform/organizations')
      return json({
        data: [organization],
        meta: { page: 1, per_page: 25, total_count: 1, total_pages: 1 },
      })
    if (pathname === '/api/v1/platform/organizations/12/users')
      return json({
        data: [member],
        meta: { page: 1, per_page: 25, total_count: 1, total_pages: 1 },
      })
    if (pathname === '/api/v1/platform/organizations/12')
      return json({ data: organization })
    throw new Error('Unexpected API request: ' + path)
  })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('platform overview', () => {
  it('summarizes organizations awaiting approval and platform totals', async () => {
    mockApi(reviewer, platformApi())
    renderApp('/platform/organizations')
    const summary = await screen.findByRole('region', {
      name: 'Platform summary',
    })
    expect(
      within(
        within(summary).getByRole('group', { name: 'Awaiting approval' }),
      ).getByText('2'),
    ).toBeVisible()
    expect(
      within(
        within(summary).getByRole('group', { name: 'Employees' }),
      ).getByText('10,250'),
    ).toBeVisible()
    expect(
      within(summary).getByRole('group', { name: 'Suspended' }),
    ).toHaveTextContent('1')
  })

  it('shows team and employee counts and the member list on organization details', async () => {
    mockApi(reviewer, platformApi())
    renderApp('/platform/organizations/12')
    expect(
      await screen.findByRole('heading', { name: 'Beacon Works' }),
    ).toBeVisible()
    expect(screen.getByText('10,000')).toBeVisible()
    const members = await screen.findByRole('table', { name: 'Team members' })
    expect(within(members).getByText('Noor Khan')).toBeVisible()
    expect(within(members).getByText('noor@example.test')).toBeVisible()
    expect(within(members).getByText('HR Generalist')).toBeVisible()
  })

  it('hides the member list without platform user access', async () => {
    const api = platformApi()
    mockApi(
      {
        ...reviewer,
        platform_permissions: ['platform.organizations.read'],
      },
      api,
    )
    renderApp('/platform/organizations/12')
    expect(
      await screen.findByRole('heading', { name: 'Beacon Works' }),
    ).toBeVisible()
    expect(screen.queryByRole('table', { name: 'Team members' })).toBeNull()
    expect(
      api.mock.calls.some(([path]) => String(path).endsWith('/users')),
    ).toBe(false)
  })
})
