import { mutate, readData, request } from '../../app/api'
import type { AuthenticatedUser } from '../authentication/api'

export const organizationStatuses = [
  'pending',
  'active',
  'rejected',
  'suspended',
] as const
export type OrganizationStatus = (typeof organizationStatuses)[number]
export const statusLabels = {
  pending: 'Pending',
  active: 'Active',
  rejected: 'Rejected',
  suspended: 'Suspended',
} satisfies Record<OrganizationStatus, string>
export type LifecycleAction = 'approve' | 'reject' | 'suspend' | 'reactivate'

export type OrganizationRow = {
  id: number
  name: string
  country_code: string
  country_name: string
  industry: string
  reporting_currency: string
  status: OrganizationStatus
  created_at: string
  status_changed_at: string | null
}

export type OrganizationDetails = OrganizationRow & {
  initial_admin: {
    first_name: string
    last_name: string
    email_address: string
    verified: boolean
  } | null
  approval_ready: boolean
  team_count: number
  employee_count: number
  lifecycle_reasons: Partial<Record<LifecycleAction, Record<string, string>>>
  impersonation_reasons: Record<string, string>
}

export type OrganizationFilters = {
  query: string
  status: OrganizationStatus | ''
  page: number
}

const path = '/platform/organizations'
export const organizationsKey = ['platform-organizations'] as const
export const organizationKey = (id: string) =>
  ['platform-organization', id] as const

export async function listOrganizations(
  filters: OrganizationFilters,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ page: String(filters.page) })
  if (filters.query) params.set('q', filters.query)
  if (filters.status) params.set('status', filters.status)
  const response = await request(path + '?' + params.toString(), { signal })
  return (await response.json()) as {
    data: OrganizationRow[]
    meta: {
      page: number
      per_page: number
      total_count: number
      total_pages: number
    }
  }
}

export async function getOrganization(id: string, signal: AbortSignal) {
  return readData<OrganizationDetails>(
    await request(path + '/' + encodeURIComponent(id), { signal }),
  )
}

export async function updateOrganization(
  id: string,
  action: LifecycleAction,
  reason: string,
) {
  return readData<OrganizationDetails>(
    await mutate(
      path + '/' + encodeURIComponent(id) + '/' + action,
      'POST',
      reason ? { reason_code: reason } : {},
    ),
  )
}

export type PlatformOverview = {
  organizations: Record<'total' | OrganizationStatus, number>
  members: number
  employees: number
}

export type OrganizationMember = {
  id: number
  first_name: string
  last_name: string
  email_address: string
  role: { id: number; name: string } | null
  status: 'active' | 'pending_verification' | 'inactive'
  verified: boolean
  created_at: string
}

export const overviewKey = ['platform-overview'] as const
export const membersKey = (id: string) =>
  ['platform-organization-members', id] as const

export async function getOverview(signal: AbortSignal) {
  return readData<PlatformOverview>(
    await request('/platform/overview', { signal }),
  )
}

export async function startImpersonation(
  userId: number,
  reasonCode: string,
  password: string,
) {
  return readData<AuthenticatedUser>(
    await mutate('/platform/impersonation', 'POST', {
      user_id: userId,
      reason_code: reasonCode,
      password,
    }),
  )
}

export async function exitImpersonation() {
  return readData<AuthenticatedUser>(
    await mutate('/platform/impersonation', 'DELETE'),
  )
}

export async function listOrganizationMembers(
  id: string,
  page: number,
  signal: AbortSignal,
) {
  const response = await request(
    `${path}/${encodeURIComponent(id)}/users?page=${page}`,
    { signal },
  )
  return (await response.json()) as {
    data: OrganizationMember[]
    meta: {
      page: number
      per_page: number
      total_count: number
      total_pages: number
    }
  }
}
