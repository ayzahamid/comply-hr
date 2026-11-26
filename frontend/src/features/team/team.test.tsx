import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const admin = {
  ...account,
  id: 3,
  first_name: 'Mira',
  last_name: 'Admin',
  email_address: 'mira@example.test',
  role: { id: 1, name: 'Organization Admin' },
  permissions: [
    'roles.manage',
    'roles.read',
    'users.invite',
    'users.manage',
    'users.read',
  ],
} satisfies AuthenticatedUser

const member = {
  id: 9,
  first_name: 'Noor',
  last_name: 'Khan',
  email_address: 'noor@example.test',
  role: { id: 2, name: 'HR Generalist' },
  status: 'active',
  verified: true,
  created_at: '2026-11-20T08:00:00Z',
}
const roles = [
  { id: 1, name: 'Organization Admin', built_in: true, protected: true },
  { id: 3, name: 'HR Coordinator', built_in: true, protected: false },
  { id: 2, name: 'HR Generalist', built_in: true, protected: false },
].map((role) => ({ ...role, permission_keys: ['employees.read'] }))
const invitation = {
  id: 5,
  email_address: 'sara@example.test',
  role: { id: 2, name: 'HR Generalist' },
  status: 'pending',
  expires_at: '2026-11-29T08:00:00Z',
  created_at: '2026-11-26T08:00:00Z',
  invited_by: { first_name: 'Mira', last_name: 'Admin' },
}

function page(data: unknown[], total = data.length) {
  return {
    data,
    meta: {
      page: 1,
      per_page: 25,
      total_count: total,
      total_pages: Math.max(1, Math.ceil(total / 25)),
    },
  }
}

type Handler = (
  path: string,
  init?: RequestInit,
) => Response | Promise<Response> | undefined

function teamApi(handler?: Handler) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const custom = await handler?.(path, init)
    if (custom) return custom
    const { pathname } = new URL(path, 'http://localhost')
    if (pathname === '/api/v1/users') return json(page([member], 30))
    if (pathname === '/api/v1/users/9') return json({ data: member })
    if (pathname === '/api/v1/roles') return json(page(roles))
    if (pathname === '/api/v1/permissions') return json({ data: [] })
    if (pathname === '/api/v1/users/9/permissions' && !init?.method)
      return json({
        data: {
          user_id: 9,
          role: { id: 2, name: 'HR Generalist', protected: false },
          inherited_permissions: [],
          overrides: {},
          permissions: [],
        },
      })
    if (pathname === '/api/v1/invitations' && !init?.method)
      return json(page([invitation]))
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

describe('organization application shell', () => {
  it('shows the organization, role and only permitted destinations', async () => {
    mockApi(admin, teamApi())
    renderApp('/login')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    const navigation = screen.getByRole('navigation', {
      name: 'Organization navigation',
    })
    expect(
      within(navigation)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Team', 'Roles', 'Your account'])
    expect(screen.getAllByText('Harbor Works')[0]).toBeVisible()
    expect(screen.getAllByText('Organization Admin')[0]).toBeVisible()
  })

  it('keeps members without team access out of team routes', async () => {
    const team = teamApi()
    mockApi(account, team)
    renderApp('/team')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Team' })).toBeNull()
    expect(team).not.toHaveBeenCalled()
  })
})

describe('team administration', () => {
  it('lists members and applies search, status, role filters and pagination', async () => {
    const team = teamApi()
    mockApi(admin, team)
    const { user } = renderApp('/team')
    expect(await screen.findByRole('heading', { name: 'Team' })).toBeVisible()
    expect(
      await screen.findByRole('link', { name: 'Noor Khan' }),
    ).toHaveAttribute('href', '/team/9')
    await user.type(
      screen.getByRole('textbox', { name: 'Search members' }),
      'noor',
    )
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await user.selectOptions(screen.getByLabelText('Status'), 'inactive')
    await user.selectOptions(
      await screen.findByLabelText('Role'),
      'HR Generalist',
    )
    await user.click(await screen.findByRole('button', { name: 'Next page' }))
    await waitFor(() => {
      const users = team.mock.calls
        .map(([path]) => new URL(path, 'http://localhost'))
        .filter((url) => url.pathname === '/api/v1/users')
        .at(-1)!
      expect(Object.fromEntries(users.searchParams)).toMatchObject({
        q: 'noor',
        status: 'inactive',
        role_id: '2',
        page: '2',
      })
    })
  })

  it('validates and sends an invitation, then maps server errors to the email field', async () => {
    let attempts = 0
    const team = teamApi((path, init) => {
      if (path === '/api/v1/invitations' && init?.method === 'POST') {
        attempts += 1
        return attempts === 1
          ? json(
              {
                data: {
                  ...invitation,
                  id: 6,
                  email_address: 'new@example.test',
                },
              },
              201,
            )
          : json({ error: { code: 'email_unavailable' } }, 422)
      }
    })
    mockApi(admin, team)
    const { user } = renderApp('/team')
    await user.click(
      await screen.findByRole('button', { name: 'Invite member' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Invite member' })
    await user.click(
      within(dialog).getByRole('button', { name: 'Send invitation' }),
    )
    expect(within(dialog).getByText('Enter a work email.')).toBeVisible()
    expect(within(dialog).getByText('Choose a role.')).toBeVisible()
    await user.type(
      within(dialog).getByLabelText('Work email'),
      'new@example.test',
    )
    await user.selectOptions(
      within(dialog).getByLabelText('Role'),
      'HR Generalist',
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Send invitation' }),
    )
    expect(
      await screen.findByText('Invitation sent to new@example.test.'),
    ).toBeVisible()
    const post = team.mock.calls.find(
      ([path, init]) =>
        path === '/api/v1/invitations' && init?.method === 'POST',
    )!
    expect(body(post[1])).toEqual({
      email_address: 'new@example.test',
      role_id: 2,
    })

    await user.click(screen.getByRole('button', { name: 'Invite member' }))
    const retry = await screen.findByRole('dialog', { name: 'Invite member' })
    await user.type(
      within(retry).getByLabelText('Work email'),
      'taken@example.test',
    )
    await user.selectOptions(
      within(retry).getByLabelText('Role'),
      'HR Generalist',
    )
    await user.click(
      within(retry).getByRole('button', { name: 'Send invitation' }),
    )
    expect(
      await within(retry).findByText('This email address can’t be invited.'),
    ).toBeVisible()
    expect(within(retry).getByLabelText('Work email')).toHaveValue(
      'taken@example.test',
    )
  })

  it('resends and confirms revocation of an outstanding invitation', async () => {
    const team = teamApi((path, init) => {
      if (path === '/api/v1/invitations/5/resend')
        return json({ data: invitation })
      if (path === '/api/v1/invitations/5' && init?.method === 'DELETE')
        return new Response(null, { status: 204 })
    })
    mockApi(admin, team)
    const { user } = renderApp('/team')
    await user.click(
      await screen.findByRole('button', {
        name: 'Resend invitation to sara@example.test',
      }),
    )
    expect(
      await screen.findByText('Invitation resent to sara@example.test.'),
    ).toBeVisible()
    await user.click(
      screen.getByRole('button', {
        name: 'Revoke invitation to sara@example.test',
      }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Revoke invitation',
    })
    expect(dialog).toHaveTextContent('sara@example.test')
    await user.click(
      within(dialog).getByRole('button', { name: 'Revoke invitation' }),
    )
    expect(
      await screen.findByText('Invitation to sara@example.test revoked.'),
    ).toBeVisible()
    expect(
      team.mock.calls.some(
        ([path, init]) =>
          path === '/api/v1/invitations/5' && init?.method === 'DELETE',
      ),
    ).toBe(true)
  })

  it('confirms deactivation, reports a refused change, and assigns a role', async () => {
    let status = 'active'
    const team = teamApi((path, init) => {
      if (path === '/api/v1/users/9' && init?.method === 'PATCH') {
        const requested = (body(init) as { status: string }).status
        if (requested === 'active')
          return json({ error: { code: 'last_administrator' } }, 409)
        status = requested
        return json({ data: { ...member, status } })
      }
      if (path === '/api/v1/users/9' && !init?.method)
        return json({ data: { ...member, status } })
      if (path === '/api/v1/users/9/role')
        return json({
          data: {
            user_id: 9,
            role: { id: 1, name: 'Organization Admin' },
            inherited_permissions: [],
            overrides: {},
            permissions: [],
          },
        })
    })
    mockApi(admin, team)
    const { user } = renderApp('/team/9')
    expect(
      await screen.findByRole('heading', { name: 'Noor Khan' }),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Deactivate account' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'Deactivate account',
    })
    expect(dialog).toHaveTextContent('existing sessions')
    await user.click(
      within(dialog).getByRole('button', { name: 'Confirm deactivation' }),
    )
    expect(await screen.findByText('Account deactivated.')).toBeVisible()
    await user.click(
      await screen.findByRole('button', { name: 'Reactivate account' }),
    )
    await user.click(
      within(
        await screen.findByRole('dialog', { name: 'Reactivate account' }),
      ).getByRole('button', { name: 'Confirm reactivation' }),
    )
    expect(
      await screen.findByText(
        'Keep at least one active administrator who can manage access.',
      ),
    ).toBeVisible()
    await user.keyboard('{Escape}')

    await user.selectOptions(
      screen.getByLabelText('Assigned role'),
      'Organization Admin',
    )
    await user.click(screen.getByRole('button', { name: 'Save role' }))
    const confirm = await screen.findByRole('dialog', {
      name: 'Change administrator access',
    })
    await user.click(
      within(confirm).getByRole('button', { name: 'Confirm role change' }),
    )
    expect(await screen.findByText('Role updated.')).toBeVisible()
    const assignment = team.mock.calls.find(
      ([path]) => path === '/api/v1/users/9/role',
    )!
    expect(body(assignment[1])).toEqual({
      role_id: 1,
      confirm_administrator_change: true,
    })
  })

  it('shows member details without actions to a reader who cannot manage accounts', async () => {
    mockApi(
      { ...admin, permissions: ['users.read'] },
      teamApi((path) =>
        path === '/api/v1/roles'
          ? json({ error: { code: 'forbidden' } }, 403)
          : undefined,
      ),
    )
    renderApp('/team/9')
    expect(
      await screen.findByRole('heading', { name: 'Noor Khan' }),
    ).toBeVisible()
    expect(screen.getByText('HR Generalist')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Deactivate account' })).toBe(
      null,
    )
    expect(screen.queryByRole('button', { name: 'Save role' })).toBe(null)
  })
})

describe('invitation acceptance', () => {
  it('shows the invited organization and email, validates, and returns to sign in', async () => {
    const acceptance = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/v1/invitation_acceptance/preview')
        return json({
          data: {
            organization: { name: 'Harbor Works' },
            email_address: 'sara@example.test',
            role: { name: 'HR Generalist' },
          },
        })
      if (path === '/api/v1/invitation_acceptance')
        return new Response(null, { status: 204 })
      throw new Error('Unexpected API request: ' + path + init?.method)
    })
    mockApi(null, acceptance)
    const { user } = renderApp('/accept-invitation#token=invite-token')
    expect(
      await screen.findByRole('heading', { name: 'Join Harbor Works' }),
    ).toBeVisible()
    expect(screen.getByText('sara@example.test')).toBeVisible()
    expect(screen.getByText(/HR Generalist/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('Enter your first name.')).toBeVisible()
    await user.type(screen.getByLabelText('First name'), 'Sara')
    await user.type(screen.getByLabelText('Last name'), 'Ali')
    await user.type(
      screen.getByLabelText('Password', { exact: true }),
      'invited-password-01',
    )
    await user.type(
      screen.getByLabelText('Confirm password'),
      'invited-password-01',
    )
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(
      await screen.findByText(
        'Your account is ready. Sign in with your new password.',
      ),
    ).toBeVisible()
    const submission = acceptance.mock.calls.find(
      ([path]) => path === '/api/v1/invitation_acceptance',
    )!
    expect(body(submission[1])).toEqual({
      token: 'invite-token',
      first_name: 'Sara',
      last_name: 'Ali',
      password: 'invited-password-01',
      password_confirmation: 'invited-password-01',
    })
  })

  it('explains an invalid or used invitation link', async () => {
    mockApi(null, async () => json({ error: { code: 'token_invalid' } }, 422))
    renderApp('/accept-invitation#token=used-token')
    expect(
      await screen.findByText(
        'This invitation link is invalid or has expired.',
      ),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute(
      'href',
      '/login',
    )
  })
})
