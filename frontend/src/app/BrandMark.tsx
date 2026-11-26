import { Box, Stack, Typography } from '@mui/material'
import { brand } from './theme'

export default function BrandMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <Stack direction="row" spacing={3} sx={{ alignItems: 'center' }}>
      <Box
        aria-hidden="true"
        sx={{
          width: 38,
          height: 38,
          flexShrink: 0,
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: 0.75,
          pb: 2.25,
          bgcolor: inverse ? brand.moss : 'primary.main',
          color: inverse ? brand.forest : 'secondary.main',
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
          color: inverse ? brand.ivory : 'text.primary',
        }}
      >
        Comply
        <Box
          component="span"
          sx={{ color: inverse ? brand.moss : 'primary.main' }}
        >
          HR
        </Box>
      </Typography>
    </Stack>
  )
}
