import {
  Alert,
  Avatar,
  Box,
  Button,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import type { AuthenticatedUser } from './api'
import AuthFrame from './AuthFrame'
import { brand } from '../../app/theme'

export default function AccountPage({
  user,
  onSignOut,
}: {
  user: AuthenticatedUser
  onSignOut: () => Promise<void>
}) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function handleSignOut() {
    setPending(true)
    setFailed(false)
    try {
      await onSignOut()
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  const accessDetails =
    user.account_scope === 'organization'
      ? [
          { label: 'Organization', value: user.organization.name },
          { label: 'Role', value: user.role?.name ?? 'No role assigned' },
        ]
      : [{ label: 'Access', value: 'Platform administrator' }]

  return (
    <AuthFrame workspace>
      <Stack spacing={8}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={4}
          sx={{
            alignItems: { xs: 'flex-start', sm: 'center' },
            justifyContent: 'space-between',
          }}
        >
          <Typography component="h1" variant="h1">
            Your account
          </Typography>
          <Button variant="outlined" onClick={handleSignOut} disabled={pending}>
            {pending ? 'Signing out…' : 'Sign out'}
          </Button>
        </Stack>
        {failed && (
          <Alert severity="error">Couldn’t sign out. Try again.</Alert>
        )}
        <Paper
          variant="outlined"
          sx={{ overflow: 'hidden', overflowWrap: 'anywhere' }}
        >
          <Stack
            direction="row"
            spacing={4}
            sx={{
              alignItems: 'center',
              bgcolor: brand.sage,
              p: { xs: 5, sm: 7 },
            }}
          >
            <Avatar
              aria-hidden="true"
              sx={{
                bgcolor: 'primary.main',
                color: 'secondary.main',
                width: 50,
                height: 50,
                fontSize: '1rem',
                fontWeight: 650,
              }}
            >
              {Array.from(user.first_name)[0]}
              {Array.from(user.last_name)[0]}
            </Avatar>
            <Typography variant="h6" component="p">
              {user.first_name} {user.last_name}
            </Typography>
          </Stack>
          <Box component="dl" sx={{ m: 0 }}>
            {[
              { label: 'Work email', value: user.email_address },
              ...accessDetails,
            ].map(({ label, value }) => (
              <Box
                key={label}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 2fr' },
                  gap: 1,
                  borderTop: 1,
                  borderColor: 'divider',
                  px: { xs: 5, sm: 7 },
                  py: 4,
                }}
              >
                <Typography
                  component="dt"
                  variant="body2"
                  color="text.secondary"
                >
                  {label}
                </Typography>
                <Typography component="dd" sx={{ m: 0 }}>
                  {value}
                </Typography>
              </Box>
            ))}
          </Box>
        </Paper>
      </Stack>
    </AuthFrame>
  )
}
