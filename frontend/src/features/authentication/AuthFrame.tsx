import CheckCircleOutlineOutlined from '@mui/icons-material/CheckCircleOutlineOutlined'
import { Box, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import BrandMark from '../../app/BrandMark'
import { brand } from '../../app/theme'

const highlights = [
  'Employee records for every country you hire in',
  'Salary ranges and averages by country and job title',
  'Role-based access that keeps compensation private',
]

export default function AuthFrame({
  children,
  workspace = false,
}: {
  children: ReactNode
  workspace?: boolean
}) {
  return (
    <Box
      sx={{
        minHeight: '100dvh',
        bgcolor: workspace ? 'background.default' : 'background.paper',
        display: 'grid',
        gridTemplateAreas: workspace
          ? '"header" "main"'
          : { xs: '"header" "main"', md: '"header artwork" "main artwork"' },
        gridTemplateColumns: workspace
          ? '1fr'
          : { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' },
        gridTemplateRows: 'auto 1fr',
      }}
    >
      <Box
        component="header"
        sx={{
          gridArea: 'header',
          borderBottom: workspace ? 1 : 0,
          borderColor: 'divider',
          bgcolor: workspace ? 'background.paper' : 'transparent',
        }}
      >
        <Stack
          direction="row"
          spacing={3}
          sx={{
            alignItems: 'center',
            maxWidth: workspace ? 1200 : 560,
            minHeight: { xs: 64, md: 76 },
            mx: 'auto',
            px: { xs: 6, sm: 10 },
          }}
        >
          <BrandMark />
        </Stack>
      </Box>
      <Box
        component="main"
        sx={{
          gridArea: 'main',
          display: 'grid',
          alignItems: workspace ? 'start' : { xs: 'start', md: 'center' },
          px: { xs: 6, sm: 10 },
          pt: workspace ? { xs: 10, md: 14 } : { xs: 10, md: 0 },
          pb: workspace ? 14 : { xs: 14, md: 20 },
          minWidth: 0,
        }}
      >
        <Box
          sx={{ width: '100%', mx: 'auto', maxWidth: workspace ? 880 : 400 }}
        >
          {children}
        </Box>
      </Box>
      {!workspace && (
        <Box
          sx={{
            gridArea: 'artwork',
            display: { xs: 'none', md: 'flex' },
            flexDirection: 'column',
            justifyContent: 'flex-end',
            m: 3,
            ml: 0,
            p: { md: 12, lg: 16 },
            borderRadius: '16px',
            color: '#FFFFFF',
            bgcolor: brand.sidebar,
            backgroundImage:
              'radial-gradient(900px 480px at 85% 0%, rgba(52, 81, 209, 0.55), transparent 60%), radial-gradient(600px 400px at 0% 100%, rgba(52, 81, 209, 0.25), transparent 60%)',
          }}
        >
          <Typography
            component="p"
            sx={{
              fontSize: 'clamp(1.75rem, 2.6vw, 2.375rem)',
              fontWeight: 650,
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              maxWidth: '16em',
            }}
          >
            Workforce and compensation management for growing teams
          </Typography>
          <Stack
            component="ul"
            spacing={3}
            sx={{ listStyle: 'none', p: 0, mt: 8, mb: 0 }}
          >
            {highlights.map((text) => (
              <Stack
                key={text}
                component="li"
                direction="row"
                spacing={3}
                sx={{ alignItems: 'center', color: brand.sidebarText }}
              >
                <CheckCircleOutlineOutlined
                  sx={{ fontSize: 20, color: '#A9B8F7' }}
                  aria-hidden
                />
                <Typography variant="body2">{text}</Typography>
              </Stack>
            ))}
          </Stack>
        </Box>
      )}
    </Box>
  )
}
