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
} satisfies AuthenticatedUser

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function mockApi(initialUser: AuthenticatedUser | null = null) {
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
