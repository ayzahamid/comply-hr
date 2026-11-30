import {
  Alert,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material'
import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { ApiError } from './app/api'
import AppShell from './app/AppShell'
import {
  currentUser,
  signIn,
  signOut,
  type AuthenticatedUser,
  type Credentials,
} from './features/authentication/api'
import AccountPage from './features/authentication/AccountPage'
import AuthFrame from './features/authentication/AuthFrame'
import LoginPage from './features/authentication/LoginPage'
import { hasPermission } from './features/authentication/permissions'
import { exitImpersonation } from './features/platform/api'

const sessionKey = ['session'] as const
const restrictedCodes = new Set([
  'email_unverified',
  'organization_pending',
  'organization_rejected',
  'organization_suspended',
])
const RegisterPage = lazy(() => import('./features/onboarding/RegisterPage'))
const VerificationPage = lazy(
  () => import('./features/onboarding/VerificationPage'),
)
const RegistrationStatusPage = lazy(
  () => import('./features/onboarding/RegistrationStatusPage'),
)
const ForgotPasswordPage = lazy(
  () => import('./features/onboarding/ForgotPasswordPage'),
)
const ResetPasswordPage = lazy(
  () => import('./features/onboarding/ResetPasswordPage'),
)
const PlatformApp = lazy(() => import('./features/platform/PlatformApp'))
const WorkspaceApp = lazy(() => import('./features/workspace/WorkspaceApp'))
const AcceptInvitationPage = lazy(
  () => import('./features/onboarding/AcceptInvitationPage'),
)

function discardPrivateData(client: QueryClient) {
  const otherQueries = {
    predicate: (query: { queryKey: readonly unknown[] }) =>
      query.queryKey[0] !== sessionKey[0] &&
      query.queryKey[0] !== 'registration-options',
  }
  void client.cancelQueries(otherQueries)
  client.removeQueries(otherQueries)
  client.getMutationCache().clear()
}

export default function App() {
  const client = useQueryClient()
  const navigate = useNavigate()
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => currentUser(signal),
    retry: false,
  })

  // Where the redirect after an identity switch lands. The session query renders the new identity a
  // moment after it is set, so the route fallbacks read this instead of racing an explicit navigation.
  const [destination, setDestination] = useState<string | null>(null)

  useEffect(() => {
    if (session.data === null) discardPrivateData(client)
  }, [client, session.data])

  async function updateSession(
    user: AuthenticatedUser | null,
    nextDestination: string | null = null,
  ) {
    await client.cancelQueries({ queryKey: sessionKey, exact: true })
    discardPrivateData(client)
    setDestination(nextDestination)
    client.setQueryData(sessionKey, user)
  }

  async function handleSignIn(credentials: Credentials) {
    try {
      await updateSession(await signIn(credentials))
    } catch (error) {
      if (!(
        error instanceof ApiError &&
        error.status === 403 &&
        error.code &&
        restrictedCodes.has(error.code)
      ))
        throw error
      await updateSession(null)
      await navigate('/registration/status', { replace: true })
    }
  }

  async function handleSignOut() {
    await signOut()
    await updateSession(null)
    await navigate('/login', { replace: true })
  }

  if (session.isPending) {
    return (
      <AuthFrame>
        <Stack
          direction="row"
          sx={{ alignItems: 'center' }}
          spacing={3}
          role="status"
        >
          <CircularProgress size={20} aria-hidden="true" />
          <Typography>Checking your session…</Typography>
        </Stack>
      </AuthFrame>
    )
  }

  if (session.isError) {
    const permissionDenied =
      session.error instanceof ApiError && session.error.permissionDenied
    return (
      <AuthFrame>
        <Stack spacing={4}>
          <Alert severity="error">
            {permissionDenied
              ? 'You don’t have permission to access this workspace.'
              : 'Couldn’t check your session.'}
          </Alert>
          <Button
            variant="outlined"
            onClick={() => void session.refetch()}
            disabled={session.isFetching}
          >
            Try again
          </Button>
        </Stack>
      </AuthFrame>
    )
  }

  const user = session.data

  async function handleImpersonationStart(target: AuthenticatedUser) {
    await updateSession(
      target,
      hasPermission(target, 'analytics.workforce.read')
        ? '/dashboard'
        : '/workspace',
    )
  }

  // Returns to the organization that was being viewed, or to sign in when the actor's own session ended.
  async function returnFromImpersonation(actor: AuthenticatedUser | null) {
    const organizationId = user?.organization?.id
    await updateSession(
      actor,
      organizationId ? `/platform/organizations/${organizationId}` : null,
    )
  }

  async function handleImpersonationExit() {
    let actor: AuthenticatedUser | null
    try {
      actor = await exitImpersonation()
    } catch (error) {
      // The view already ended elsewhere, so continue with whatever session remains.
      if (!(
        error instanceof ApiError && [401, 403, 409].includes(error.status)
      ))
        throw error
      actor = await currentUser(new AbortController().signal)
    }
    await returnFromImpersonation(actor)
  }

  async function handleImpersonationExpired() {
    try {
      const current = await currentUser(new AbortController().signal)
      if (!current?.impersonation) await returnFromImpersonation(current)
    } catch {
      void session.refetch()
    }
  }

  const canAccessPlatform = hasPermission(user, 'platform.organizations.read')
  const home = canAccessPlatform
    ? '/platform/organizations'
    : hasPermission(user, 'analytics.workforce.read')
      ? '/dashboard'
      : '/workspace'
  return (
    <Suspense
      fallback={
        <AuthFrame>
          <Typography role="status">Loading…</Typography>
        </AuthFrame>
      }
    >
      <Routes>
        <Route
          path="/login"
          element={
            user ? (
              <Navigate to={home} replace />
            ) : (
              <LoginPage onSignIn={handleSignIn} />
            )
          }
        />
        <Route
          path="/platform/*"
          element={
            user && canAccessPlatform ? (
              <PlatformApp
                user={user}
                signOut={handleSignOut}
                onImpersonate={handleImpersonationStart}
              />
            ) : (
              <Navigate
                to={user ? (destination ?? '/workspace') : '/login'}
                replace
              />
            )
          }
        />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerificationPage />} />
        <Route
          path="/registration/status"
          element={<RegistrationStatusPage onSignOut={handleSignOut} />}
        />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route
          path="/reset-password"
          element={<ResetPasswordPage onReset={() => updateSession(null)} />}
        />
        <Route
          path="/accept-invitation"
          element={
            <AcceptInvitationPage onAccepted={() => updateSession(null)} />
          }
        />
        <Route
          path="/*"
          element={
            user?.account_scope === 'organization' ? (
              <WorkspaceApp
                user={user}
                signOut={handleSignOut}
                exitImpersonation={handleImpersonationExit}
                impersonationExpired={() => void handleImpersonationExpired()}
              />
            ) : user && !canAccessPlatform ? (
              <AppShell
                navigationLabel="Platform navigation"
                items={[{ to: '/workspace', label: 'Your account' }]}
                name={`${user.first_name} ${user.last_name}`}
                detail="Platform administrator"
                signOut={handleSignOut}
              >
                <AccountPage user={user} />
              </AppShell>
            ) : (
              <Navigate to={user ? (destination ?? home) : '/login'} replace />
            )
          }
        />
      </Routes>
    </Suspense>
  )
}
