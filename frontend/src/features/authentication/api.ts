export type AuthenticatedUser = {
  id: number
  first_name: string
  last_name: string
  email_address: string
  account_scope: 'organization' | 'platform'
  organization: { id: number; name: string } | null
}

export type Credentials = { email_address: string; password: string }

export class AuthApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super('Authentication request failed')
    this.status = status
  }
}

async function request(path: string, options: RequestInit = {}) {
  const response = await fetch('/api/v1' + path, {
    ...options,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json', ...options.headers },
  })
  if (!response.ok) throw new AuthApiError(response.status)
  return response
}

async function readData<T>(response: Response): Promise<T> {
  const { data } = (await response.json()) as { data: T }
  return data
}

async function csrfHeaders() {
  const { csrf_token } = await readData<{ csrf_token: string }>(
    await request('/csrf'),
  )
  return { 'X-CSRF-Token': csrf_token }
}

export async function currentUser(signal: AbortSignal) {
  try {
    return await readData<AuthenticatedUser>(await request('/me', { signal }))
  } catch (error) {
    if (error instanceof AuthApiError && error.status === 401) return null
    throw error
  }
}

export async function signIn(credentials: Credentials) {
  return readData<AuthenticatedUser>(
    await request('/session', {
      method: 'POST',
      headers: { ...(await csrfHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    }),
  )
}

export async function signOut() {
  await request('/session', { method: 'DELETE', headers: await csrfHeaders() })
}
