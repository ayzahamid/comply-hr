import { Box, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { brand } from '../../app/theme'
import ledger from '../../assets/workspace-ledger.webp'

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
        bgcolor: 'background.default',
        display: 'grid',
        gridTemplateAreas: workspace
          ? '"header" "main"'
          : { xs: '"header" "main"', md: '"header artwork" "main artwork"' },
        gridTemplateColumns: workspace ? '1fr' : { xs: '1fr', md: '1fr 1fr' },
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
            maxWidth: workspace ? 1200 : 760,
            minHeight: { xs: 76, md: workspace ? 80 : 96 },
            mx: 'auto',
            px: { xs: 6, sm: 10, md: 14 },
          }}
        >
          <Box
            aria-hidden="true"
            sx={{
              width: 38,
              height: 38,
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              gap: 0.75,
              pb: 2.25,
              bgcolor: 'primary.main',
              color: 'secondary.main',
            }}
          >
            {[9, 14, 19].map((height) => (
              <Box
                key={height}
                sx={{
                  width: 4,
                  height,
                  borderRadius: '1px',
                  bgcolor: 'currentColor',
                }}
              />
            ))}
          </Box>
          <Typography
            sx={{
              fontSize: '1.3rem',
              fontWeight: 750,
              letterSpacing: '-0.035em',
            }}
          >
            Comply
            <Box component="span" sx={{ color: 'primary.main' }}>
              HR
            </Box>
          </Typography>
        </Stack>
      </Box>
      <Box
        component="main"
        sx={{
          gridArea: 'main',
          display: 'grid',
          alignItems: workspace ? 'start' : { xs: 'start', md: 'center' },
          px: { xs: 6, sm: 10, md: 14 },
          pt: workspace ? { xs: 12, md: 18 } : { xs: 13, sm: 17, md: 5 },
          pb: workspace ? 14 : { xs: 14, md: 23 },
          minWidth: 0,
        }}
      >
        <Box
          sx={{ width: '100%', mx: 'auto', maxWidth: workspace ? 880 : 416 }}
        >
          {children}
        </Box>
      </Box>
      {!workspace && (
        <Box
          sx={{
            gridArea: 'artwork',
            display: { xs: 'none', md: 'flex' },
            alignItems: 'flex-end',
            minHeight: 660,
            m: 5,
            ml: 0,
            p: { md: 10, lg: 14 },
            borderRadius: 1.5,
            color: brand.ivory,
            bgcolor: brand.forest,
            backgroundImage: {
              md:
                'linear-gradient(0deg, #121c13 0%, transparent 35%), url("' +
                ledger +
                '")',
            },
            backgroundPosition: 'center 52%',
            backgroundSize: 'cover',
          }}
        >
          <Typography
            component="p"
            sx={{
              fontFamily: brand.serif,
              fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
              letterSpacing: '-0.045em',
              lineHeight: 1.08,
              maxWidth: '11em',
            }}
          >
            Human resources &amp; compensation
          </Typography>
        </Box>
      )}
    </Box>
  )
}
