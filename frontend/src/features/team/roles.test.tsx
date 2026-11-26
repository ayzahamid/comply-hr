import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const admin = {
  ...account,
  id: 3,
  first_name: 'Mira',
  last_name: 'Admin',
  role: { id: 1, name: 'Organization Admin' },
  permissions: [
    'roles.manage',
    'roles.read',
    'users.invite',
    'users.manage',
    'users.read',
  ],
} satisfies AuthenticatedUser

const permission = (
  key: string,
  group: string,
  label: string,
  prerequisites: string[] = [],
  admin_only = false,
) => ({
  key,
  group,
  label,
  description: `${label} description.`,
  prerequisites,
  admin_only,
})
const catalog = [
  permission('employees.read', 'Employees', 'View employees'),
  permission('compensation.read', 'Compensation', 'View compensation', [
    'employees.read',
  ]),
  permission('compensation.update', 'Compensation', 'Edit compensation', [
    'compensation.read',
  ]),
  permission(
    'users.invite',
    'Team management',
    'Invite team members',
    ['users.read'],
    true,
  ),
  permission('users.read', 'Team management', 'View team members'),
]
const roles = [
  {
    id: 1,
    name: 'Organization Admin',
    built_in: true,
    protected: true,
    permission_keys: catalog.map(({ key }) => key),
  },
  {
    id: 7,
    name: 'Payroll reviewer',
    built_in: false,
    protected: false,
    permission_keys: ['employees.read', 'compensation.read'],
  },
]
const member = {
  id: 9,
  first_name: 'Noor',
  last_name: 'Khan',
  email_address: 'noor@example.test',
  role: { id: 7, name: 'Payroll reviewer' },
  status: 'active',
  verified: true,
  created_at: '2026-11-20T08:00:00Z',
}

type Handler = (
  path: string,
  init?: RequestInit,
) => Response | Promise<Response> | undefined

function rolesApi(handler?: Handler) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const custom = await handler?.(path, init)
    if (custom) return custom
    const { pathname } = new URL(path, 'http://localhost')
    if (pathname === '/api/v1/permissions') return json({ data: catalog })
    if (pathname === '/api/v1/roles' && !init?.method)
      return json({
        data: roles,
        meta: { page: 1, per_page: 100, total_count: 2, total_pages: 1 },
      })
    const role = roles.find(({ id }) => pathname === `/api/v1/roles/${id}`)
    if (role && !init?.method) return json({ data: role })
    if (pathname === '/api/v1/users/9') return json({ data: member })
    throw new Error('Unexpected API request: ' + path)
  })
}

function body(init?: RequestInit) {
  return JSON.parse(String(init?.body)) as unknown
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('role management', () => {
  it('lists roles and shows a protected role as read-only grouped permissions', async () => {
    mockApi(admin, rolesApi())
    const { user } = renderApp('/roles')
    expect(await screen.findByRole('heading', { name: 'Roles' })).toBeVisible()
    const table = await screen.findByRole('table', { name: 'Roles' })
    expect(within(table).getByText('Protected')).toBeVisible()
    expect(within(table).getByText('Custom')).toBeVisible()
    await user.click(
      within(table).getByRole('link', { name: 'Organization Admin' }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Organization Admin' }),
    ).toBeVisible()
    expect(
      screen.getByText(
        'Organization Admin always has every permission and cannot be edited.',
      ),
    ).toBeVisible()
    const compensation = screen.getByRole('group', { name: 'Compensation' })
    expect(
      within(compensation).getByRole('checkbox', { name: /View compensation/ }),
    ).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
  })

  it('creates a custom role and keeps prerequisite permissions consistent', async () => {
    const api = rolesApi((path, init) => {
      if (path === '/api/v1/roles' && init?.method === 'POST')
        return json({ data: { ...roles[1], id: 8, name: 'Analyst' } }, 201)
      if (path === '/api/v1/roles/8')
        return json({ data: { ...roles[1], id: 8, name: 'Analyst' } })
    })
    mockApi(admin, api)
    const { user } = renderApp('/roles')
    await user.click(await screen.findByRole('link', { name: 'Create role' }))
    await user.type(await screen.findByLabelText('Role name'), 'Analyst')
    expect(
      screen.queryByRole('checkbox', { name: /Invite team members/ }),
    ).toBeNull()
    await user.click(
      screen.getByRole('checkbox', { name: /Edit compensation/ }),
    )
    expect(
      screen.getByRole('checkbox', { name: /View compensation/ }),
    ).toBeChecked()
    expect(
      screen.getByRole('checkbox', { name: /View employees/ }),
    ).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: /View employees/ }))
    expect(
      screen.getByRole('checkbox', { name: /Edit compensation/ }),
    ).not.toBeChecked()
    await user.click(
      screen.getByRole('checkbox', { name: /View compensation/ }),
    )
    await user.click(screen.getByRole('button', { name: 'Create role' }))
    expect(await screen.findByText('Role created.')).toBeVisible()
    const post = api.mock.calls.find(
      ([path, init]) => path === '/api/v1/roles' && init?.method === 'POST',
    )!
    expect(body(post[1])).toEqual({
      name: 'Analyst',
      permission_keys: ['employees.read', 'compensation.read'],
    })
  })

  it('explains refused changes, saves permissions, and confirms deletion', async () => {
    let saves = 0
    const api = rolesApi((path, init) => {
      if (path === '/api/v1/roles/7' && init?.method === 'PATCH') {
        saves += 1
        return saves === 1
          ? json({ error: { code: 'forbidden' } }, 403)
          : json({ data: { ...roles[1], permission_keys: ['employees.read'] } })
      }
      if (path === '/api/v1/roles/7' && init?.method === 'DELETE')
        return json({ error: { code: 'role_in_use' } }, 409)
    })
    mockApi(admin, api)
    const { user } = renderApp('/roles/7')
    expect(
      await screen.findByRole('heading', { name: 'Payroll reviewer' }),
    ).toBeVisible()
    await user.click(
      screen.getByRole('checkbox', { name: /View compensation/ }),
    )
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(
      await screen.findByText(
        'You can only change permissions you hold, and not your own access.',
      ),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Role saved.')).toBeVisible()
    const patch = api.mock.calls.findLast(
      ([path, init]) => path === '/api/v1/roles/7' && init?.method === 'PATCH',
    )!
    expect(body(patch[1])).toEqual({ permission_keys: ['employees.read'] })

    await user.click(screen.getByRole('button', { name: 'Delete role' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete role' })
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete role' }),
    )
    expect(
      await within(dialog).findByText(
        'Roles with members or outstanding invitations can’t be deleted.',
      ),
    ).toBeVisible()
  })

  it('hides role management from members without role access', async () => {
    const api = rolesApi()
    mockApi({ ...admin, permissions: ['users.read'] }, api)
    renderApp('/roles')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Roles' })).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
})

describe('individual permission overrides', () => {
  const access = {
    user_id: 9,
    role: { id: 7, name: 'Payroll reviewer', protected: false },
    inherited_permissions: ['employees.read', 'compensation.read'],
    overrides: { 'compensation.read': 'deny' },
    permissions: ['employees.read'],
  }

  it('distinguishes role, override and effective access and saves only changed overrides', async () => {
    const api = rolesApi((path, init) => {
      if (path === '/api/v1/users/9/permissions' && !init?.method)
        return json({ data: access })
      if (path === '/api/v1/users/9/permissions' && init?.method === 'PATCH')
        return json({
          data: {
            ...access,
            overrides: { 'compensation.update': 'allow' },
            permissions: [
              'employees.read',
              'compensation.read',
              'compensation.update',
            ],
          },
        })
    })
    mockApi(admin, api)
    const { user } = renderApp('/team/9')
    const section = await screen.findByRole('region', {
      name: 'Individual permissions',
    })
    const row = await within(section).findByRole('row', {
      name: /View compensation/,
    })
    expect(within(row).getByText('Granted')).toBeVisible()
    expect(within(row).getByText('Denied')).toBeVisible()
    expect(
      within(row).getByLabelText('View compensation override'),
    ).toHaveValue('deny')
    expect(
      within(section).queryByLabelText('Invite team members override'),
    ).toBeNull()

    await user.selectOptions(
      within(row).getByLabelText('View compensation override'),
      'inherit',
    )
    await user.selectOptions(
      within(section).getByLabelText('Edit compensation override'),
      'allow',
    )
    await user.click(
      within(section).getByRole('button', { name: 'Save permissions' }),
    )
    expect(await screen.findByText('Permissions saved.')).toBeVisible()
    const patch = api.mock.calls.find(
      ([path, init]) =>
        path === '/api/v1/users/9/permissions' && init?.method === 'PATCH',
    )!
    expect(body(patch[1])).toEqual({
      overrides: {
        'compensation.read': 'inherit',
        'compensation.update': 'allow',
      },
    })
    await waitFor(() =>
      expect(
        within(
          within(section).getByRole('row', { name: /Edit compensation/ }),
        ).getByText('Allowed'),
      ).toBeVisible(),
    )
  })

  it('explains that administrators always hold every permission', async () => {
    mockApi(
      admin,
      rolesApi((path) => {
        if (path === '/api/v1/users/9')
          return json({
            data: { ...member, role: { id: 1, name: 'Organization Admin' } },
          })
        if (path === '/api/v1/users/9/permissions')
          return json({
            data: {
              ...access,
              role: { id: 1, name: 'Organization Admin', protected: true },
              overrides: {},
            },
          })
      }),
    )
    renderApp('/team/9')
    expect(
      await screen.findByText(
        'Administrators always have every permission. Individual overrides don’t apply.',
      ),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Save permissions' }),
    ).toBeNull()
  })
})
