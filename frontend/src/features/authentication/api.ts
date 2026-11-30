import { ApiError, mutate, readData, request } from '../../app/api.ts'

type UserIdentity = {
  id: number
  first_name: string
  last_name: string
  email_address: string
}

type NamedRecord = { id: number; name: string }

// Present while a platform administrator views the tenant app as this user.
export type ImpersonationState = {
  actor: { first_name: string; last_name: string }
  started_at: string
  expires_at: string
  reason_code: string
}

export type AuthenticatedUser = UserIdentity & {
  impersonation?: ImpersonationState | null
} & (
    | {
        account_scope: 'organization'
        organization: NamedRecord & { reporting_currency: string }
        role: NamedRecord | null
        permissions: string[]
        platform_permissions: []
      }
    | {
        account_scope: 'platform'
        organization: null
        role: null
        permissions: []
        platform_permissions: string[]
      }
  )

export type Credentials = { email_address: string; password: string }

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
    await mutate('/session', 'POST', credentials),
  )
}

export async function signOut() {
  await mutate('/session', 'DELETE')
}
