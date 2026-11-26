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
import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ApiError } from './app/api'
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

const sessionKey = ['session'] as const

function discardPrivateData(client: QueryClient) {
  const otherQueries = {
    predicate: (query: { queryKey: readonly unknown[] }) =>
      query.queryKey[0] !== sessionKey[0],
  }
  void client.cancelQueries(otherQueries)
  client.removeQueries(otherQueries)
  client.getMutationCache().clear()
}

export default function App() {
  const client = useQueryClient()
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => currentUser(signal),
    retry: false,
  })

  useEffect(() => {
    if (session.data === null) discardPrivateData(client)
  }, [client, session.data])

  async function updateSession(user: AuthenticatedUser | null) {
    await client.cancelQueries({ queryKey: sessionKey, exact: true })
    discardPrivateData(client)
    client.setQueryData(sessionKey, user)
  }

  async function handleSignIn(credentials: Credentials) {
    await updateSession(await signIn(credentials))
  }

  async function handleSignOut() {
    await signOut()
    await updateSession(null)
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
  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? (
            <Navigate to="/workspace" replace />
          ) : (
            <LoginPage onSignIn={handleSignIn} />
          )
        }
      />
      <Route
        path="/workspace"
        element={
          user ? (
            <AccountPage user={user} onSignOut={handleSignOut} />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
      <Route
        path="*"
        element={<Navigate to={user ? '/workspace' : '/login'} replace />}
      />
    </Routes>
  )
}
