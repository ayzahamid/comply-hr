import { Box, Stack, Typography } from '@mui/material'
import { brand } from './theme'

export default function BrandMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <Stack direction="row" spacing={2.5} sx={{ alignItems: 'center' }}>
      <Box
        aria-hidden="true"
        sx={{
          width: 30,
          height: 30,
          flexShrink: 0,
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: '3px',
          pb: '7px',
          bgcolor: brand.primary,
          color: '#FFFFFF',
          boxShadow: 'inset 0 -1px 0 rgba(0, 0, 0, 0.15)',
        }}
      >
        {[7, 11, 15].map((height) => (
          <Box
            key={height}
            sx={{
              width: 3,
              height,
              borderRadius: '1px',
              bgcolor: 'currentColor',
            }}
          />
        ))}
      </Box>
      <Typography
        sx={{
          fontSize: '1.0625rem',
          fontWeight: 700,
          letterSpacing: '-0.02em',
          color: inverse ? '#FFFFFF' : 'text.primary',
        }}
      >
        Comply
        <Box
          component="span"
          sx={{ color: inverse ? '#A9B8F7' : 'primary.main' }}
        >
          HR
        </Box>
      </Typography>
    </Stack>
  )
}
