import type { AuthenticatedUser } from './api'

export function hasPermission(
  user: AuthenticatedUser | null | undefined,
  permission: string,
) {
  const permissions: readonly string[] =
    user?.account_scope === 'platform'
      ? user.platform_permissions
      : (user?.permissions ?? [])
  return permissions.includes(permission)
}
