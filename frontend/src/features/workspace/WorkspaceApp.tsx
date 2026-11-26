import { Typography } from '@mui/material'
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppShell, { type ShellItem } from '../../app/AppShell'
import AccountPage from '../authentication/AccountPage'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'

const TeamPage = lazy(() => import('../team/TeamPage'))
const MemberPage = lazy(() => import('../team/MemberPage'))
const RolesPage = lazy(() => import('../team/RolesPage'))
const RolePage = lazy(() => import('../team/RolePage'))
const SettingsPage = lazy(() => import('../settings/SettingsPage'))

export default function WorkspaceApp({
  user,
  signOut,
}: {
  user: AuthenticatedUser & { account_scope: 'organization' }
  signOut: () => Promise<void>
}) {
  const can = (permission: string) => hasPermission(user, permission)
  const items: ShellItem[] = [
    { to: '/workspace', label: 'Your account' },
    ...(can('users.read') ? [{ to: '/team', label: 'Team' }] : []),
    ...(can('roles.read') ? [{ to: '/roles', label: 'Roles' }] : []),
    ...(can('organization.read')
      ? [{ to: '/settings', label: 'Settings' }]
      : []),
  ]
  const guard = (permission: string, page: ReactNode) =>
    can(permission) ? page : <Navigate to="/workspace" replace />

  return (
    <AppShell
      navigationLabel="Organization navigation"
      items={items}
      context={user.organization.name}
      name={`${user.first_name} ${user.last_name}`}
      detail={user.role?.name ?? 'No role assigned'}
      signOut={signOut}
    >
      <Suspense fallback={<Typography role="status">Loading…</Typography>}>
        <Routes>
          <Route path="workspace" element={<AccountPage user={user} />} />
          <Route
            path="team"
            element={guard('users.read', <TeamPage user={user} />)}
          />
          <Route
            path="team/:id"
            element={guard('users.read', <MemberPage user={user} />)}
          />
          <Route
            path="roles"
            element={guard('roles.read', <RolesPage user={user} />)}
          />
          <Route
            path="roles/new"
            element={guard('roles.manage', <RolePage user={user} creating />)}
          />
          <Route
            path="roles/:id"
            element={guard('roles.read', <RolePage user={user} />)}
          />
          <Route
            path="settings"
            element={guard('organization.read', <SettingsPage user={user} />)}
          />
          <Route path="*" element={<Navigate to="/workspace" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  )
}
