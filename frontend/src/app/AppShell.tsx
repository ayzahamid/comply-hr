import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined'
import LogoutOutlined from '@mui/icons-material/LogoutOutlined'
import {
  Alert,
  Avatar,
  Box,
  Button,
  Divider,
  Stack,
  Typography,
} from '@mui/material'
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import BrandMark from './BrandMark'
import { initials } from './initials'
import { brand } from './theme'

export type ShellItem = { to: string; label: string; icon?: ReactNode }

export default function AppShell({
  navigationLabel,
  items,
  context,
  name,
  detail,
  signOut,
  banner,
  children,
}: {
  navigationLabel: string
  items: ShellItem[]
  context?: string
  name: string
  detail: string
  signOut: () => Promise<void>
  // A full-width notice above the shell, such as the impersonation banner.
  banner?: ReactNode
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
          md: '240px minmax(0, 1fr)',
        },
        gridTemplateRows: banner ? { md: 'auto 1fr' } : undefined,
      }}
    >
      {banner}
      <Box
        component="aside"
        sx={{
          bgcolor: brand.sidebar,
          color: brand.sidebarText,
        }}
      >
        <Stack
          direction={{ xs: 'row', md: 'column' }}
          sx={{
            px: 3,
            py: { xs: 3, md: 5 },
            position: { md: 'sticky' },
            top: 0,
            maxHeight: { md: '100dvh' },
            overflowY: { md: 'auto' },
            gap: { xs: 3, md: 7 },
            alignItems: { xs: 'center', md: 'stretch' },
            flexWrap: 'wrap',
          }}
        >
          <Box sx={{ px: 2 }}>
            <BrandMark inverse />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="overline"
              component="p"
              sx={{
                color: brand.sidebarMuted,
                px: 3,
                mb: 1.5,
                display: { xs: 'none', md: 'block' },
              }}
            >
              Menu
            </Typography>
            <Stack
              component="nav"
              aria-label={navigationLabel}
              direction={{ xs: 'row', md: 'column' }}
              sx={{ gap: 0.5, flexWrap: 'wrap' }}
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
                    startIcon={item.icon}
                    sx={{
                      justifyContent: 'flex-start',
                      width: { md: '100%' },
                      minHeight: 36,
                      px: 3,
                      fontWeight: current ? 600 : 500,
                      color: current ? '#FFFFFF' : brand.sidebarText,
                      bgcolor: current ? brand.sidebarActive : 'transparent',
                      '& .MuiButton-startIcon': {
                        mr: 2.5,
                        color: current ? '#A9B8F7' : brand.sidebarMuted,
                      },
                      '& .MuiSvgIcon-root': { fontSize: 19 },
                      '&:hover': {
                        bgcolor: 'rgba(255, 255, 255, 0.06)',
                        color: '#FFFFFF',
                      },
                      '&.Mui-focusVisible': { outlineColor: '#A9B8F7' },
                    }}
                  >
                    {item.label}
                  </Button>
                )
              })}
            </Stack>
          </Box>
        </Stack>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Box
          component="header"
          sx={{
            position: 'sticky',
            top: 0,
            zIndex: 'appBar',
            bgcolor: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'saturate(180%) blur(8px)',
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
              px: { xs: 4, sm: 6, lg: 8 },
              minHeight: 60,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Stack
              direction="row"
              spacing={2}
              sx={{
                alignItems: 'center',
                minWidth: 0,
                color: 'text.secondary',
              }}
            >
              {context && (
                <>
                  <ApartmentOutlined sx={{ fontSize: 18 }} aria-hidden />
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{ fontWeight: 600, color: 'text.primary' }}
                  >
                    {context}
                  </Typography>
                </>
              )}
            </Stack>
            <Stack
              direction="row"
              spacing={3}
              sx={{ alignItems: 'center', flexShrink: 0 }}
            >
              <Avatar aria-hidden sx={{ width: 32, height: 32 }}>
                {initials(name)}
              </Avatar>
              <Box sx={{ minWidth: 0, display: { xs: 'none', sm: 'block' } }}>
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 600, lineHeight: 1.3 }}
                >
                  {name}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', lineHeight: 1.3 }}
                >
                  {detail}
                </Typography>
              </Box>
              <Divider orientation="vertical" flexItem sx={{ my: 3 }} />
              <Button
                size="small"
                variant="outlined"
                startIcon={<LogoutOutlined sx={{ fontSize: 16 }} />}
                onClick={() => void exit()}
                disabled={pending}
              >
                {pending ? 'Signing out…' : 'Sign out'}
              </Button>
            </Stack>
          </Stack>
        </Box>
        <Stack
          component="main"
          spacing={6}
          sx={{
            width: '100%',
            maxWidth: 1360,
            mx: 'auto',
            px: { xs: 4, sm: 6, lg: 8 },
            py: { xs: 6, md: 8 },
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
