import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const reviewer = {
  ...account,
  id: 2,
  first_name: 'Priya',
  last_name: 'Ops',
  account_scope: 'platform',
  organization: null,
  role: null,
  permissions: [],
  platform_permissions: [
    'platform.impersonation.start',
    'platform.organizations.read',
    'platform.users.read',
  ],
  impersonation: null,
} satisfies AuthenticatedUser

const expiresAt = '2026-11-30T14:35:00Z'
const viewing = {
  ...account,
  id: 41,
  first_name: 'Noor',
  last_name: 'Khan',
  organization: { id: 12, name: 'Harbor Works', reporting_currency: 'USD' },
  role: { id: 2, name: 'HR Generalist' },
  permissions: ['classifications.read', 'employees.read'],
  impersonation: {
    actor: { first_name: 'Priya', last_name: 'Ops' },
    started_at: '2026-11-30T14:20:00Z',
    expires_at: expiresAt,
    reason_code: 'support_request',
  },
} satisfies AuthenticatedUser

const organization = {
  id: 12,
  name: 'Harbor Works',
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
  impersonation_reasons: {
    support_request: 'Support request',
    demonstration: 'Demonstration',
  },
  team_count: 3,
  employee_count: 2,
}

const noor = {
  id: 41,
  first_name: 'Noor',
  last_name: 'Khan',
  email_address: 'noor@example.test',
  role: { id: 2, name: 'HR Generalist' },
  status: 'active',
  verified: true,
  created_at: '2026-11-20T08:00:00Z',
}
const members = [
  noor,
  { ...noor, id: 42, first_name: 'Zane', status: 'inactive' },
  {
    ...noor,
    id: 43,
    first_name: 'Pia',
    status: 'pending_verification',
    verified: false,
  },
]

const employee = {
  id: 21,
  employee_code: 'EMP-001',
  first_name: 'Sara',
  last_name: 'Malik',
  full_name: 'Sara Malik',
  work_email: 'sara@harbor.test',
  country_code: 'PK',
  country_name: 'Pakistan',
  job_title: { id: 11, name: 'Engineer' },
  department: null,
  employment_type: 'full_time',
  employment_status: 'active',
  hire_date: '2025-03-01',
  created_at: '2026-11-20T08:00:00Z',
  updated_at: '2026-11-20T08:00:00Z',
}

const endTime = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
}).format(new Date(expiresAt))

type Handler = (path: string, init?: RequestInit) => Response | undefined

function api(status = 'active', handler?: Handler) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const custom = handler?.(path, init)
    if (custom) return custom
    const { pathname } = new URL(path, 'http://localhost')
    if (pathname === '/api/v1/platform/organizations/12/users')
      return json({
        data: members,
        meta: { page: 1, per_page: 25, total_count: 3, total_pages: 1 },
      })
    if (pathname === '/api/v1/platform/organizations/12')
      return json({ data: { ...organization, status } })
    if (pathname === '/api/v1/employees')
      return json({
        data: [employee],
        meta: { page: 1, per_page: 25, total_count: 1, total_pages: 1 },
      })
    throw new Error('Unexpected API request: ' + path)
  })
}

async function openViewAs() {
  const table = await screen.findByRole('table', { name: 'Team members' })
  return within(table).getByRole('button', { name: 'View as Noor Khan' })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('view as', () => {
  it('offers View as only for eligible members of an active organization', async () => {
    mockApi(reviewer, api())
    renderApp('/platform/organizations/12')
    const table = await screen.findByRole('table', { name: 'Team members' })
    expect(
      within(table).getByRole('button', { name: 'View as Noor Khan' }),
    ).toBeVisible()
    expect(
      within(table).getAllByRole('button', { name: /^View as/ }),
    ).toHaveLength(1)
  })

  it('hides View as without the permission or for a suspended organization', async () => {
    mockApi(
      {
        ...reviewer,
        platform_permissions: [
          'platform.organizations.read',
          'platform.users.read',
        ],
      },
      api(),
    )
    renderApp('/platform/organizations/12')
    let table = await screen.findByRole('table', { name: 'Team members' })
    expect(within(table).queryByRole('button', { name: /^View as/ })).toBeNull()
    cleanup()

    mockApi(reviewer, api('suspended'))
    renderApp('/platform/organizations/12')
    table = await screen.findByRole('table', { name: 'Team members' })
    expect(within(table).queryByRole('button', { name: /^View as/ })).toBeNull()
  })

  it('explains the session, validates the form and shows a password error', async () => {
    const calls: unknown[] = []
    mockApi(
      reviewer,
      api('active', (path, init) => {
        if (path === '/api/v1/platform/impersonation' && init?.method) {
          calls.push(JSON.parse(String(init.body)))
          return json(
            { error: { code: 'reauthentication_failed', message: 'x' } },
            422,
          )
        }
      }),
    )
    const { user } = renderApp('/platform/organizations/12')
    await user.click(await openViewAs())

    const dialog = await screen.findByRole('dialog', {
      name: 'View as Noor Khan',
    })
    expect(dialog).toHaveTextContent(/read-only/)
    expect(dialog).toHaveTextContent(/salaries/)
    expect(dialog).toHaveTextContent(/15 minutes/)
    expect(dialog).toHaveTextContent(/audited/)

    await user.click(within(dialog).getByRole('button', { name: 'Start' }))
    expect(await within(dialog).findByText('Choose a reason.')).toBeVisible()
    expect(within(dialog).getByText('Enter your password.')).toBeVisible()
    expect(calls).toHaveLength(0)

    await user.selectOptions(
      within(dialog).getByLabelText('Reason'),
      'support_request',
    )
    await user.type(
      within(dialog).getByLabelText('Your password'),
      'wrong-password',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Start' }))
    expect(
      await within(dialog).findByText('The password is incorrect.'),
    ).toBeVisible()
    expect(within(dialog).getByLabelText('Your password')).toHaveFocus()
    expect(calls).toEqual([
      {
        user_id: 41,
        reason_code: 'support_request',
        password: 'wrong-password',
      },
    ])
  })

  it('switches to the target, discards private data and shows the banner', async () => {
    const session = mockApi(
      reviewer,
      api('active', (path, init) => {
        if (path === '/api/v1/platform/impersonation' && init?.method) {
          session.setCurrentUser(viewing)
          return json({ data: viewing }, 201)
        }
      }),
    )
    const { client, user } = renderApp('/platform/organizations/12')
    await user.click(await openViewAs())
    const dialog = await screen.findByRole('dialog', {
      name: 'View as Noor Khan',
    })
    await user.selectOptions(
      within(dialog).getByLabelText('Reason'),
      'support_request',
    )
    await user.type(
      within(dialog).getByLabelText('Your password'),
      'synthetic-password',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Start' }))

    const banner = await screen.findByRole('region', { name: 'View as' })
    expect(banner).toHaveTextContent(
      `Viewing as Noor Khan (HR Generalist) at Harbor Works · read-only · ends ${endTime}`,
    )
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(client.getQueryData(['platform-organization', '12'])).toBeUndefined()
    expect(client.getQueryData(['session'])).toEqual(viewing)
  })

  it('hides salary and write controls while viewing as an administrator', async () => {
    mockApi(
      {
        ...viewing,
        role: { id: 1, name: 'Organization Admin' },
        permissions: [
          'analytics.workforce.read',
          'audit_logs.read',
          'classifications.read',
          'employees.read',
          'organization.read',
          'roles.read',
          'users.read',
        ],
      },
      api(),
    )
    const { user } = renderApp('/employees')
    const table = await screen.findByRole('table', { name: 'Employees' })
    expect(screen.getByRole('region', { name: 'View as' })).toBeVisible()
    expect(within(table).queryByText(/Salary/)).toBeNull()
    expect(screen.queryByRole('link', { name: 'Add employee' })).toBeNull()
    const navigation = screen.getByRole('navigation', {
      name: 'Organization navigation',
    })
    expect(
      within(navigation).queryByRole('link', { name: 'Compensation' }),
    ).toBeNull()
    expect(
      within(navigation).queryByRole('link', { name: 'Classifications' }),
    ).toBeNull()

    await user.click(
      within(table).getByRole('button', { name: 'Actions for Sara Malik' }),
    )
    const menu = await screen.findByRole('menu')
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(1)
    expect(within(menu).queryByText(/Edit|Delete/)).toBeNull()
  })

  it('exits back to the organization page as the platform administrator', async () => {
    const exits: string[] = []
    const session = mockApi(
      viewing,
      api('active', (path, init) => {
        if (path === '/api/v1/platform/impersonation' && init?.method) {
          exits.push(init.method)
          session.setCurrentUser(reviewer)
          return json({ data: reviewer })
        }
      }),
    )
    const { client, user } = renderApp('/workspace')
    const banner = await screen.findByRole('region', { name: 'View as' })
    await user.click(within(banner).getByRole('button', { name: 'Exit' }))

    expect(
      await screen.findByRole('heading', { name: 'Harbor Works' }),
    ).toBeVisible()
    expect(exits).toEqual(['DELETE'])
    expect(screen.queryByRole('region', { name: 'View as' })).toBeNull()
    expect(client.getQueryData(['session'])).toEqual(reviewer)
  })

  it('returns to the administrator once the view expires', async () => {
    const session = mockApi(
      {
        ...viewing,
        impersonation: {
          ...viewing.impersonation,
          expires_at: new Date(Date.now() - 1000).toISOString(),
        },
      },
      api(),
    )
    renderApp('/workspace')
    await screen.findByRole('region', { name: 'View as' })
    session.setCurrentUser(reviewer)

    await waitFor(
      () =>
        expect(screen.queryByRole('region', { name: 'View as' })).toBeNull(),
      { timeout: 4000 },
    )
    expect(
      await screen.findByRole('heading', { name: 'Harbor Works' }),
    ).toBeVisible()
  })
})
