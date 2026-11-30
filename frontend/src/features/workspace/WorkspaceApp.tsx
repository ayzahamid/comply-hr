import SpaceDashboardOutlined from '@mui/icons-material/SpaceDashboardOutlined'
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined'
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined'
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined'
import GroupsOutlined from '@mui/icons-material/GroupsOutlined'
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined'
import SettingsOutlined from '@mui/icons-material/SettingsOutlined'
import AccountCircleOutlined from '@mui/icons-material/AccountCircleOutlined'
import { Typography } from '@mui/material'
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppShell, { type ShellItem } from '../../app/AppShell'
import AccountPage from '../authentication/AccountPage'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import ImpersonationBanner from '../platform/ImpersonationBanner'

const EmployeesPage = lazy(() => import('../employees/EmployeesPage'))
const NewEmployeePage = lazy(() => import('../employees/NewEmployeePage'))
const EmployeePage = lazy(() => import('../employees/EmployeePage'))
const ClassificationsPage = lazy(
  () => import('../classifications/ClassificationsPage'),
)
const TeamPage = lazy(() => import('../team/TeamPage'))
const MemberPage = lazy(() => import('../team/MemberPage'))
const RolesPage = lazy(() => import('../team/RolesPage'))
const RolePage = lazy(() => import('../team/RolePage'))
const SettingsPage = lazy(() => import('../settings/SettingsPage'))
const DashboardPage = lazy(() => import('../dashboard/DashboardPage'))
const CompensationPage = lazy(() => import('../compensation/CompensationPage'))

export default function WorkspaceApp({
  user,
  signOut,
  exitImpersonation,
  impersonationExpired,
}: {
  user: AuthenticatedUser & { account_scope: 'organization' }
  signOut: () => Promise<void>
  exitImpersonation: () => Promise<void>
  impersonationExpired: () => void
}) {
  const can = (permission: string) => hasPermission(user, permission)
  const items: ShellItem[] = [
    ...(can('analytics.workforce.read')
      ? [
          {
            to: '/dashboard',
            label: 'Dashboard',
            icon: <SpaceDashboardOutlined />,
          },
        ]
      : []),
    ...(can('employees.read')
      ? [{ to: '/employees', label: 'Employees', icon: <PeopleAltOutlined /> }]
      : []),
    ...(can('analytics.compensation.read')
      ? [
          {
            to: '/compensation',
            label: 'Compensation',
            icon: <PaymentsOutlined />,
          },
        ]
      : []),
    ...(can('classifications.manage')
      ? [
          {
            to: '/classifications',
            label: 'Classifications',
            icon: <AccountTreeOutlined />,
          },
        ]
      : []),
    ...(can('users.read')
      ? [{ to: '/team', label: 'Team', icon: <GroupsOutlined /> }]
      : []),
    ...(can('roles.read')
      ? [{ to: '/roles', label: 'Roles', icon: <AdminPanelSettingsOutlined /> }]
      : []),
    ...(can('organization.read')
      ? [{ to: '/settings', label: 'Settings', icon: <SettingsOutlined /> }]
      : []),
    {
      to: '/workspace',
      label: 'Your account',
      icon: <AccountCircleOutlined />,
    },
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
      banner={
        user.impersonation && (
          <ImpersonationBanner
            user={user}
            impersonation={user.impersonation}
            onExit={exitImpersonation}
            onExpired={impersonationExpired}
          />
        )
      }
    >
      <Suspense fallback={<Typography role="status">Loading…</Typography>}>
        <Routes>
          <Route path="workspace" element={<AccountPage user={user} />} />
          <Route
            path="dashboard"
            element={guard(
              'analytics.workforce.read',
              <DashboardPage user={user} />,
            )}
          />
          <Route
            path="compensation"
            element={guard(
              'analytics.compensation.read',
              <CompensationPage user={user} />,
            )}
          />
          <Route
            path="employees"
            element={guard('employees.read', <EmployeesPage user={user} />)}
          />
          <Route
            path="employees/new"
            element={guard('employees.create', <NewEmployeePage user={user} />)}
          />
          <Route
            path="employees/:id"
            element={guard('employees.read', <EmployeePage user={user} />)}
          />
          <Route
            path="classifications"
            element={guard('classifications.manage', <ClassificationsPage />)}
          />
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
