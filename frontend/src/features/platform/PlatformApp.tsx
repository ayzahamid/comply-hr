import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppShell from '../../app/AppShell'
import type { AuthenticatedUser } from '../authentication/api'
import OrganizationPage from './OrganizationPage'
import OrganizationsPage from './OrganizationsPage'

export default function PlatformApp({
  user,
  signOut,
  onImpersonate,
}: {
  user: AuthenticatedUser
  signOut: () => Promise<void>
  onImpersonate: (user: AuthenticatedUser) => Promise<void>
}) {
  return (
    <AppShell
      navigationLabel="Platform navigation"
      items={[
        {
          to: '/platform/organizations',
          label: 'Organizations',
          icon: <ApartmentOutlined />,
        },
      ]}
      name={`${user.first_name} ${user.last_name}`}
      detail="Platform administrator"
      signOut={signOut}
    >
      <Routes>
        <Route path="organizations" element={<OrganizationsPage />} />
        <Route
          path="organizations/:id"
          element={
            <OrganizationPage user={user} onImpersonate={onImpersonate} />
          }
        />
        <Route
          path="*"
          element={<Navigate to="/platform/organizations" replace />}
        />
      </Routes>
    </AppShell>
  )
}
