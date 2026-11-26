import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from './App'
import type { AuthenticatedUser } from './features/authentication/api'

const account = {
  id: 7,
  first_name: 'Amina',
  last_name: 'Khan',
  email_address: 'amina@example.test',
  account_scope: 'organization',
  organization: { id: 1, name: 'Harbor Works' },
  role: { id: 4, name: 'HR Coordinator' },
  permissions: ['employees.read', 'employees.update_general'],
  platform_permissions: [],
} satisfies AuthenticatedUser

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function mockApi(
  initialUser: AuthenticatedUser | null = null,
  extra?: (path: string, init?: RequestInit) => Promise<Response>,
) {
  let currentUser = initialUser
  const login = vi.fn(async () => json({ data: account }, 201))
  const logout = vi.fn(async () => new Response(null, { status: 204 }))
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/v1/me') {
      return currentUser ? json({ data: currentUser }) : json({}, 401)
    }
    if (path === '/api/v1/csrf') return json({ data: { csrf_token: 'masked' } })
    if (path === '/api/v1/session' && init?.method === 'POST') return login()
    if (path === '/api/v1/session' && init?.method === 'DELETE') return logout()
    if (extra) return extra(path, init)
    throw new Error('Unexpected API request: ' + path)
  })
  vi.stubGlobal('fetch', fetchMock)
  return {
    fetchMock,
    login,
    logout,
    setCurrentUser: (user: typeof currentUser) => {
      currentUser = user
    },
  }
}

function renderApp(path = '/login') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { client, user }
}

async function fillLogin(user: ReturnType<typeof userEvent.setup>) {
  await user.type(
    await screen.findByLabelText('Work email'),
    'amina@example.test',
  )
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    'test-password',
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('authentication interface', () => {
  it('redirects a signed-out visitor to the login form', async () => {
    mockApi()
    renderApp('/workspace')
    expect(
      await screen.findByRole('heading', { name: 'Sign in to ComplyHR' }),
    ).toBeVisible()
    expect(screen.getByLabelText('Work email')).toHaveAttribute(
      'autocomplete',
      'username',
    )
    expect(
      screen.queryByRole('heading', { name: 'Your account' }),
    ).not.toBeInTheDocument()
  })

  it('waits for the session request before showing protected content', async () => {
    let respond!: (response: Response) => void
    vi.stubGlobal(
      'fetch',
      () =>
        new Promise<Response>((resolve) => {
          respond = resolve
        }),
    )
    renderApp('/workspace')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Checking your session',
    )
    expect(screen.queryByText('Amina Khan')).not.toBeInTheDocument()
    await act(async () => respond(json({ data: account })))
    expect(await screen.findByText('Amina Khan')).toBeVisible()
  })

  it('redirects authenticated visitors away from the login form', async () => {
    mockApi(account)
    renderApp()
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(screen.getByText('Harbor Works')).toBeVisible()
    expect(screen.getByText('HR Coordinator')).toBeVisible()
  })

  it('shows when the organization account has no assigned role', async () => {
    mockApi({ ...account, role: null, permissions: [] })
    renderApp('/workspace')
    expect(await screen.findByText('No role assigned')).toBeVisible()
  })

  it('shows platform access without a tenant role', async () => {
    mockApi({
      ...account,
      account_scope: 'platform',
      organization: null,
      role: null,
      permissions: [],
    })
    renderApp('/workspace')
    expect(await screen.findByText('Platform administrator')).toBeVisible()
    expect(screen.queryByText('HR Coordinator')).not.toBeInTheDocument()
    expect(screen.queryByText('No role assigned')).not.toBeInTheDocument()
  })

  it('distinguishes forbidden access from an invalid session', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(json({ error: { code: 'forbidden' } }, 403)),
    )
    renderApp('/workspace')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You don’t have permission to access this workspace.',
    )
    expect(
      screen.queryByRole('heading', { name: 'Sign in to ComplyHR' }),
    ).not.toBeInTheDocument()
  })

  it('reports required and invalid fields without submitting', async () => {
    const { login } = mockApi()
    const { user } = renderApp()
    await user.click(await screen.findByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Enter your work email.')).toBeVisible()
    expect(screen.getByText('Enter your password.')).toBeVisible()
    expect(screen.getByLabelText('Work email')).toHaveFocus()
    await user.type(screen.getByLabelText('Work email'), 'invalid')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeVisible()
    expect(login).not.toHaveBeenCalled()
  })

  it('toggles password visibility without losing its value', async () => {
    mockApi()
    const { user } = renderApp()
    const password = await screen.findByLabelText('Password', { exact: true })
    await user.type(password, 'test-password')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(password).toHaveValue('test-password')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('submits by keyboard with CSRF, prevents duplicates, and opens the workspace', async () => {
    let complete!: (response: Response) => void
    const { fetchMock, login } = mockApi()
    login.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve
        }),
    )
    const { user } = renderApp()
    await fillLogin(user)
    await user.keyboard('{Enter}')
    const pending = await screen.findByRole('button', { name: 'Signing in…' })
    expect(pending).toBeDisabled()
    await user.keyboard('{Enter}')
    expect(login).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/session',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'X-CSRF-Token': 'masked' }),
      }),
    )
    await act(async () => complete(json({ data: account }, 201)))
    expect(await screen.findByText('Amina Khan')).toBeVisible()
  })

  it.each([
    [
      'incorrect credentials',
      401,
      'The email address or password is incorrect.',
    ],
    [
      'rate limiting',
      429,
      'Too many sign-in attempts. Try again in a few minutes.',
    ],
    [
      'a network failure',
      0,
      'Couldn’t sign in. Check your connection and try again.',
    ],
  ])('shows feedback after %s', async (_case, status, message) => {
    const { login } = mockApi()
    if (status) login.mockResolvedValue(json({}, status))
    else login.mockRejectedValue(new TypeError('Network failed'))
    const { user } = renderApp()
    await fillLogin(user)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    await waitFor(() => expect(alert).toHaveFocus())
  })

  it('calls logout and clears private state', async () => {
    const { logout } = mockApi(account)
    const { client, user } = renderApp('/workspace')
    client.setQueryData(['private', 'sample'], 'Sensitive')
    await user.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(
      await screen.findByRole('heading', { name: 'Sign in to ComplyHR' }),
    ).toBeVisible()
    expect(logout).toHaveBeenCalledTimes(1)
    expect(client.getQueryData(['session'])).toBeNull()
    expect(screen.queryByText('HR Coordinator')).not.toBeInTheDocument()
    expect(client.getQueryData(['private', 'sample'])).toBeUndefined()
  })

  it('removes account data after backend session invalidation', async () => {
    const { setCurrentUser } = mockApi(account)
    const { client } = renderApp('/workspace')
    expect(await screen.findByText('Amina Khan')).toBeVisible()
    client.setQueryData(['private', 'sample'], 'Sensitive')
    setCurrentUser(null)
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['session'] })
    })
    expect(
      await screen.findByRole('heading', { name: 'Sign in to ComplyHR' }),
    ).toBeVisible()
    expect(screen.queryByText('Amina Khan')).not.toBeInTheDocument()
    expect(client.getQueryData(['session'])).toBeNull()
    expect(screen.queryByText('HR Coordinator')).not.toBeInTheDocument()
    expect(client.getQueryData(['private', 'sample'])).toBeUndefined()
  })
})

describe('organization onboarding and recovery', () => {
  const options = {
    countries: [
      { code: 'PK', name: 'Pakistan' },
      { code: 'GB', name: 'United Kingdom' },
    ],
    currencies: ['USD', 'EUR', 'PKR'],
    default_currency: 'USD',
  }

  it('validates registration and submits independent country and currency selections', async () => {
    const register = vi.fn(async (init?: RequestInit) => {
      expect(init?.method).toBe('POST')
      return json({ data: { status: 'submitted' } }, 202)
    })
    mockApi(null, (path, init) =>
      path === '/api/v1/registration_options'
        ? Promise.resolve(json({ data: options }))
        : register(init),
    )
    const { user } = renderApp('/register')
    const submit = await screen.findByRole('button', {
      name: 'Register organization',
    })
    await user.click(submit)
    expect(
      await screen.findByText('Enter your organization name.'),
    ).toBeVisible()

    await user.type(screen.getByLabelText('Organization name'), 'Beacon Works')
    await user.type(screen.getByLabelText('Industry'), 'Logistics')
    await user.selectOptions(screen.getByLabelText('Country'), 'PK')
    expect(screen.getByLabelText('Reporting currency')).toHaveValue('USD')
    await user.selectOptions(screen.getByLabelText('Reporting currency'), 'EUR')
    await user.type(screen.getByLabelText('First name'), 'Mira')
    await user.type(screen.getByLabelText('Last name'), 'Khan')
    await user.type(screen.getByLabelText('Work email'), 'mira@example.test')
    await user.type(
      screen.getByLabelText('Password', { exact: true }),
      'synthetic-password',
    )
    await user.type(
      screen.getByLabelText('Confirm password'),
      'synthetic-password',
    )
    await user.click(submit)
    expect(
      await screen.findByRole('heading', { name: 'Check your inbox' }),
    ).toBeVisible()
    expect(JSON.parse(String(register.mock.calls[0][0]?.body))).toMatchObject({
      organization: { country_code: 'PK', reporting_currency: 'EUR' },
      administrator: { email_address: 'mira@example.test' },
    })
  })

  it('keeps registration data and shows a server field error', async () => {
    mockApi(null, async (path) =>
      path === '/api/v1/registration_options'
        ? json({ data: options })
        : json(
            {
              error: {
                code: 'validation_failed',
                fields: { name: ['Use a shorter organization name.'] },
              },
            },
            422,
          ),
    )
    const { user } = renderApp('/register')
    await user.type(
      await screen.findByLabelText('Organization name'),
      'Beacon Works',
    )
    await user.type(screen.getByLabelText('Industry'), 'Logistics')
    await user.selectOptions(screen.getByLabelText('Country'), 'PK')
    await user.type(screen.getByLabelText('First name'), 'Mira')
    await user.type(screen.getByLabelText('Last name'), 'Khan')
    await user.type(screen.getByLabelText('Work email'), 'mira@example.test')
    await user.type(
      screen.getByLabelText('Password', { exact: true }),
      'synthetic-password',
    )
    await user.type(
      screen.getByLabelText('Confirm password'),
      'synthetic-password',
    )
    await user.click(
      screen.getByRole('button', { name: 'Register organization' }),
    )
    expect(
      await screen.findByText('Use a shorter organization name.'),
    ).toBeVisible()
    expect(screen.getByLabelText('Organization name')).toHaveValue(
      'Beacon Works',
    )
  })

  it('verifies explicitly and shows that approval is still pending', async () => {
    const pending = {
      status: 'organization_pending',
      organization: { name: 'Beacon Works' },
      can_resend_verification: false,
    }
    const verify = vi.fn(async () => json({ data: pending }))
    mockApi(null, async (path) =>
      path === '/api/v1/registration_status'
        ? json({ data: pending })
        : verify(),
    )
    const { user } = renderApp('/verify-email#token=synthetic')
    const button = await screen.findByRole('button', { name: 'Verify email' })
    expect(verify).not.toHaveBeenCalled()
    await user.click(button)
    expect(
      await screen.findByRole('heading', { name: 'Awaiting approval' }),
    ).toBeVisible()
    expect(screen.getByText('Email verified.')).toBeVisible()
    expect(screen.getByText(/Beacon Works/)).toBeVisible()
  })

  it('shows the expired verification state and a path to request another link', async () => {
    mockApi(null, async () => json({ error: { code: 'token_invalid' } }, 422))
    const { user } = renderApp('/verify-email#token=expired')
    await user.click(
      await screen.findByRole('button', { name: 'Verify email' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This verification link is invalid or has expired.',
    )
    expect(
      screen.getByRole('link', { name: 'Sign in to resend' }),
    ).toHaveAttribute('href', '/login')
  })

  it('guides a proven unverified account to the restricted resend flow', async () => {
    const { login } = mockApi(null, async (path) =>
      path.endsWith('registration_status')
        ? json({
            data: {
              status: 'email_unverified',
              organization: { name: 'Beacon Works' },
              can_resend_verification: true,
            },
          })
        : json({ data: { status: 'submitted' } }, 202),
    )
    login.mockResolvedValue(json({ error: { code: 'email_unverified' } }, 403))
    const { user } = renderApp('/login')
    await fillLogin(user)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(
      await screen.findByRole('button', { name: 'Resend verification email' }),
    )
    expect(
      await screen.findByText('Verification email requested.'),
    ).toBeVisible()
  })

  it('acknowledges password recovery without identifying accounts', async () => {
    mockApi(null, async () => json({ data: { status: 'submitted' } }, 202))
    const { user } = renderApp('/forgot-password')
    await user.type(
      await screen.findByLabelText('Work email'),
      'nobody@example.test',
    )
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByText(/If an account matches/)).toBeVisible()
  })

  it('validates matching passwords before sending the reset and returns to login', async () => {
    const reset = vi.fn(async () => new Response(null, { status: 204 }))
    mockApi(null, reset)
    const { user } = renderApp('/reset-password#token=synthetic')
    await user.type(
      await screen.findByLabelText('New password', { exact: true }),
      'synthetic-new-password',
    )
    const confirmation = screen.getByLabelText('Confirm password')
    await user.type(confirmation, 'wrong')
    await user.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(await screen.findByText('Passwords must match.')).toBeVisible()
    expect(reset).not.toHaveBeenCalled()
    await user.clear(confirmation)
    await user.type(confirmation, 'synthetic-new-password')
    await user.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(
      await screen.findByRole('heading', { name: 'Sign in to ComplyHR' }),
    ).toBeVisible()
    expect(
      screen.getByText('Password updated. Sign in with your new password.'),
    ).toBeVisible()
  })
})

describe('platform organization administration', () => {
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
    ],
  } satisfies AuthenticatedUser
  const organization = {
    id: 12,
    name: 'Beacon Works',
    country_code: 'PK',
    country_name: 'Pakistan',
    industry: 'Logistics',
    reporting_currency: 'EUR',
    status: 'pending',
    created_at: '2026-11-26T08:00:00Z',
    status_changed_at: null,
    initial_admin: {
      first_name: 'Mira',
      last_name: 'Khan',
      email_address: 'mira@example.test',
      verified: true,
    },
    approval_ready: true,
    lifecycle_reasons: {
      reject: {
        insufficient_information: 'Insufficient registration information',
      },
      suspend: { security_review: 'Security review' },
    },
  }

  it('opens the platform list with real rows and applies search, status and pagination', async () => {
    const listing = vi.fn(async (path: string) => {
      const page = new URL(path, 'http://localhost').searchParams.get('page')
      return json({
        data: [organization],
        meta: {
          page: Number(page || '1'),
          per_page: 25,
          total_count: 51,
          total_pages: 3,
        },
      })
    })
    mockApi(reviewer, listing)
    const { user } = renderApp('/login')
    expect(
      await screen.findByRole('heading', { name: 'Organizations' }),
    ).toBeVisible()
    expect(
      await screen.findByRole('link', { name: 'Beacon Works' }),
    ).toBeVisible()
    await user.type(
      screen.getByRole('textbox', { name: 'Search organizations' }),
      'Beacon',
    )
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await user.selectOptions(screen.getByLabelText('Status'), 'pending')
    await user.click(await screen.findByRole('button', { name: 'Next page' }))
    await waitFor(() => {
      const url = new URL(listing.mock.lastCall![0], 'http://localhost')
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        q: 'Beacon',
        status: 'pending',
        page: '2',
      })
    })
  })

  it('keeps tenant accounts in their workspace when they request a platform route', async () => {
    const platform = vi.fn(async () => json({}))
    mockApi(account, platform)
    renderApp('/platform/organizations/12')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(platform).not.toHaveBeenCalled()
  })

  it('shows review details, confirms approval, and renders the resulting server state', async () => {
    const approve = vi.fn(async () =>
      json({
        data: { ...organization, status: 'active', approval_ready: false },
      }),
    )
    mockApi(reviewer, async (path) =>
      path.endsWith('/approve') ? approve() : json({ data: organization }),
    )
    const { user } = renderApp('/platform/organizations/12')
    expect(
      await screen.findByRole('heading', { name: 'Beacon Works' }),
    ).toBeVisible()
    expect(screen.getByText('mira@example.test')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Suspend organization' }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Approve organization' }),
    )
    expect(
      await screen.findByRole('dialog', { name: 'Approve organization' }),
    ).toBeVisible()
    expect(approve).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm approval' }))
    expect(await screen.findByText('Organization approved.')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Suspend organization' }),
    ).toBeVisible()
  })

  it('explains missing approval prerequisites and retains a rejection reason after a failed operation', async () => {
    mockApi(reviewer, async (path) =>
      path.endsWith('/reject')
        ? json({ error: { code: 'service_unavailable' } }, 503)
        : json({ data: { ...organization, approval_ready: false } }),
    )
    const { user } = renderApp('/platform/organizations/12')
    expect(await screen.findByText(/must verify their email/)).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Approve organization' }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Reject registration' }),
    )
    const confirm = await screen.findByRole('button', {
      name: 'Confirm rejection',
    })
    expect(confirm).toBeDisabled()
    await user.selectOptions(
      screen.getByLabelText('Reason'),
      'insufficient_information',
    )
    await user.click(confirm)
    expect(
      await screen.findByText('Couldn’t update the organization. Try again.'),
    ).toBeVisible()
    expect(screen.getByLabelText('Reason')).toHaveValue(
      'insufficient_information',
    )
  })
})
