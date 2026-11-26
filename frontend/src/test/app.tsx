import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import App from '../App'
import type { AuthenticatedUser } from '../features/authentication/api'

export const account = {
  id: 7,
  first_name: 'Amina',
  last_name: 'Khan',
  email_address: 'amina@example.test',
  account_scope: 'organization',
  organization: { id: 1, name: 'Harbor Works', reporting_currency: 'USD' },
  role: { id: 4, name: 'HR Coordinator' },
  permissions: ['employees.read', 'employees.update_general'],
  platform_permissions: [],
} satisfies AuthenticatedUser

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function mockApi(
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

export function renderApp(path = '/login') {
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
