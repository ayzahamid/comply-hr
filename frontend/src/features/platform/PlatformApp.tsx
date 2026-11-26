import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import BrandMark from '../../app/BrandMark'
import { brand } from '../../app/theme'
import type { AuthenticatedUser } from '../authentication/api'
import OrganizationPage from './OrganizationPage'
import OrganizationsPage from './OrganizationsPage'

export default function PlatformApp({
  user,
  signOut,
}: {
  user: AuthenticatedUser
  signOut: () => Promise<void>
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

  async function exit() {
    setError(false)
    setPending(true)
    try {
      await signOut()
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <Box
      sx={{
        display: 'grid',
        minHeight: '100dvh',
        bgcolor: 'background.default',
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          md: '224px minmax(0, 1fr)',
        },
      }}
    >
      <Box
        component="aside"
        sx={{
          bgcolor: brand.forest,
          color: brand.ivory,
          px: { xs: 5, md: 6 },
          py: { xs: 4, md: 8 },
        }}
      >
        <Stack
          spacing={{ xs: 3, md: 10 }}
          direction={{ xs: 'row', md: 'column' }}
          sx={{
            alignItems: { xs: 'center', md: 'stretch' },
            justifyContent: 'space-between',
            gap: 2,
            flexWrap: 'wrap',
          }}
        >
          <BrandMark inverse />
          <Box component="nav" aria-label="Platform navigation">
            <Button
              component={Link}
              to="/platform/organizations"
              aria-current="page"
              sx={{
                justifyContent: 'flex-start',
                width: { md: '100%' },
                color: brand.ivory,
                bgcolor: '#365444',
                '&:hover': { bgcolor: '#42614D' },
                '&.Mui-focusVisible': { outlineColor: brand.moss },
              }}
            >
              Organizations
            </Button>
          </Box>
        </Stack>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Box
          component="header"
          sx={{
            bgcolor: 'background.paper',
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <Stack
            direction="row"
            spacing={3}
            sx={{
              maxWidth: 1360,
              mx: 'auto',
              px: { xs: 5, sm: 8, lg: 12 },
              py: 4,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <Typography sx={{ fontWeight: 700 }}>
                {user.first_name} {user.last_name}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Platform administrator
              </Typography>
            </Box>
            <Button
              variant="outlined"
              onClick={() => void exit()}
              disabled={pending}
              sx={{ flexShrink: 0 }}
            >
              {pending ? 'Signing out…' : 'Sign out'}
            </Button>
          </Stack>
        </Box>
        <Stack
          component="main"
          spacing={5}
          sx={{
            width: '100%',
            maxWidth: 1360,
            mx: 'auto',
            px: { xs: 5, sm: 8, lg: 12 },
            py: { xs: 7, md: 10 },
            minWidth: 0,
          }}
        >
          {error && (
            <Alert severity="error">Couldn’t sign out. Try again.</Alert>
          )}
          <Routes>
            <Route path="organizations" element={<OrganizationsPage />} />
            <Route
              path="organizations/:id"
              element={<OrganizationPage user={user} />}
            />
            <Route
              path="*"
              element={<Navigate to="/platform/organizations" replace />}
            />
          </Routes>
        </Stack>
      </Box>
    </Box>
  )
}
