import { ApiError, readData, request } from '../../app/api.ts'

type UserIdentity = {
  id: number
  first_name: string
  last_name: string
  email_address: string
}

type NamedRecord = { id: number; name: string }

export type AuthenticatedUser = UserIdentity &
  (
    | {
        account_scope: 'organization'
        organization: NamedRecord
        role: NamedRecord | null
        permissions: string[]
      }
    | {
        account_scope: 'platform'
        organization: null
        role: null
        permissions: []
      }
  )

export type Credentials = { email_address: string; password: string }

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
    if (error instanceof ApiError && error.status === 401) return null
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
