import { mutate, readData, request } from '../../app/api'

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
  lifecycle_reasons: Partial<Record<LifecycleAction, Record<string, string>>>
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
