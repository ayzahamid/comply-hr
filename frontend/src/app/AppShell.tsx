import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import BrandMark from './BrandMark'
import { brand } from './theme'

export type ShellItem = { to: string; label: string }

export default function AppShell({
  navigationLabel,
  items,
  context,
  name,
  detail,
  signOut,
  children,
}: {
  navigationLabel: string
  items: ShellItem[]
  context?: string
  name: string
  detail: string
  signOut: () => Promise<void>
  children: ReactNode
}) {
  const { pathname } = useLocation()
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
          <Stack spacing={2} sx={{ minWidth: 0 }}>
            <BrandMark inverse />
            {context && (
              <Typography
                variant="body2"
                sx={{
                  color: brand.moss,
                  fontWeight: 650,
                  overflowWrap: 'anywhere',
                  display: { xs: 'none', md: 'block' },
                }}
              >
                {context}
              </Typography>
            )}
          </Stack>
          <Stack
            component="nav"
            aria-label={navigationLabel}
            direction={{ xs: 'row', md: 'column' }}
            sx={{ gap: 1.5, flexWrap: 'wrap' }}
          >
            {items.map((item) => {
              const current =
                pathname === item.to || pathname.startsWith(item.to + '/')
              return (
                <Button
                  key={item.to}
                  component={Link}
                  to={item.to}
                  aria-current={current ? 'page' : undefined}
                  sx={{
                    justifyContent: 'flex-start',
                    width: { md: '100%' },
                    color: brand.ivory,
                    bgcolor: current ? '#365444' : 'transparent',
                    '&:hover': { bgcolor: '#42614D' },
                    '&.Mui-focusVisible': { outlineColor: brand.moss },
                  }}
                >
                  {item.label}
                </Button>
              )
            })}
          </Stack>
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
              <Typography sx={{ fontWeight: 700 }}>{name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {detail}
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
          {children}
        </Stack>
      </Box>
    </Box>
  )
}
