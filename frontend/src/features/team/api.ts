import { mutate, readData, request } from '../../app/api'

export const memberStatuses = [
  'active',
  'pending_verification',
  'inactive',
] as const
export type MemberStatus = (typeof memberStatuses)[number]
export const memberStatusLabels = {
  active: 'Active',
  pending_verification: 'Awaiting verification',
  inactive: 'Inactive',
} satisfies Record<MemberStatus, string>

type NamedRecord = { id: number; name: string }
type Page<T> = {
  data: T[]
  meta: {
    page: number
    per_page: number
    total_count: number
    total_pages: number
  }
}

export type TeamMember = {
  id: number
  first_name: string
  last_name: string
  email_address: string
  role: NamedRecord | null
  status: MemberStatus
  verified: boolean
  created_at: string
}

export type Role = NamedRecord & {
  built_in: boolean
  protected: boolean
  permission_keys: string[]
}

export type Invitation = {
  id: number
  email_address: string
  role: NamedRecord
  status: 'pending' | 'expired'
  expires_at: string
  created_at: string
  invited_by: { first_name: string; last_name: string }
}

export type MemberFilters = {
  query: string
  status: MemberStatus | ''
  roleId: string
  page: number
}

export const teamKey = ['team'] as const
export const membersKey = [...teamKey, 'members'] as const
export const memberKey = (id: string) => [...teamKey, 'member', id] as const
export const invitationsKey = [...teamKey, 'invitations'] as const
export const rolesKey = ['roles'] as const

export async function listMembers(filters: MemberFilters, signal: AbortSignal) {
  const params = new URLSearchParams({ page: String(filters.page) })
  if (filters.query) params.set('q', filters.query)
  if (filters.status) params.set('status', filters.status)
  if (filters.roleId) params.set('role_id', filters.roleId)
  const response = await request('/users?' + params.toString(), { signal })
  return (await response.json()) as Page<TeamMember>
}

export async function getMember(id: string, signal: AbortSignal) {
  return readData<TeamMember>(
    await request('/users/' + encodeURIComponent(id), { signal }),
  )
}

export async function changeMemberStatus(
  id: number,
  status: 'active' | 'inactive',
) {
  return readData<TeamMember>(
    await mutate('/users/' + String(id), 'PATCH', { status }),
  )
}

export async function assignRole(
  id: number,
  roleId: number,
  confirmAdministratorChange: boolean,
) {
  await mutate('/users/' + String(id) + '/role', 'PATCH', {
    role_id: roleId,
    confirm_administrator_change: confirmAdministratorChange,
  })
}

export async function listRoles(signal: AbortSignal) {
  const response = await request('/roles?per_page=100', { signal })
  return ((await response.json()) as Page<Role>).data
}

export async function listInvitations(signal: AbortSignal) {
  const response = await request('/invitations?per_page=100', { signal })
  return (await response.json()) as Page<Invitation>
}

export async function createInvitation(email_address: string, role_id: number) {
  return readData<Invitation>(
    await mutate('/invitations', 'POST', { email_address, role_id }),
  )
}

export async function resendInvitation(id: number) {
  return readData<Invitation>(
    await mutate('/invitations/' + String(id) + '/resend', 'POST'),
  )
}

export async function revokeInvitation(id: number) {
  await mutate('/invitations/' + String(id), 'DELETE')
}

export const accessErrors: Record<string, string> = {
  last_administrator:
    'Keep at least one active administrator who can manage access.',
  administrator_ineligible:
    'Only an active, verified account can become an administrator.',
  invalid_transition: 'This account changed. Refresh and try again.',
  forbidden: 'You don’t have permission to make this change.',
}

export type Permission = {
  key: string
  group: string
  label: string
  description: string
  prerequisites: string[]
  admin_only: boolean
}

export type Override = 'inherit' | 'allow' | 'deny'

export type MemberAccess = {
  user_id: number
  role: (NamedRecord & { protected: boolean }) | null
  inherited_permissions: string[]
  overrides: Record<string, Exclude<Override, 'inherit'>>
  permissions: string[]
}

export const permissionsKey = ['permissions'] as const
export const roleKey = (id: string) => [...rolesKey, id] as const
export const accessKey = (id: string) => [...teamKey, 'access', id] as const

export async function listPermissions(signal: AbortSignal) {
  return readData<Permission[]>(await request('/permissions', { signal }))
}

export async function getRole(id: string, signal: AbortSignal) {
  return readData<Role>(
    await request('/roles/' + encodeURIComponent(id), { signal }),
  )
}

export async function createRole(name: string, permission_keys: string[]) {
  return readData<Role>(
    await mutate('/roles', 'POST', { name, permission_keys }),
  )
}

export async function updateRole(id: number, permission_keys: string[]) {
  return readData<Role>(
    await mutate('/roles/' + String(id), 'PATCH', { permission_keys }),
  )
}

export async function deleteRole(id: number) {
  await mutate('/roles/' + String(id), 'DELETE')
}

export async function getAccess(id: string, signal: AbortSignal) {
  return readData<MemberAccess>(
    await request('/users/' + encodeURIComponent(id) + '/permissions', {
      signal,
    }),
  )
}

export async function updateOverrides(
  id: number,
  overrides: Record<string, Override>,
) {
  return readData<MemberAccess>(
    await mutate('/users/' + String(id) + '/permissions', 'PATCH', {
      overrides,
    }),
  )
}

export const delegationError =
  'You can only change permissions you hold, and not your own access.'

export function groupPermissions(permissions: Permission[]) {
  const groups = new Map<string, Permission[]>()
  for (const permission of permissions)
    groups.set(permission.group, [
      ...(groups.get(permission.group) ?? []),
      permission,
    ])
  return [...groups]
}

export function roleType(role: Role) {
  return role.protected ? 'Protected' : role.built_in ? 'Built-in' : 'Custom'
}
