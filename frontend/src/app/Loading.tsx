import { CircularProgress, Stack, Typography } from '@mui/material'
import BrandMark from './BrandMark'

// Inline loading for a page region or section, centered in the space it replaces.
export function LoadingState({ label }: { label: string }) {
  return (
    <Stack
      role="status"
      direction="row"
      spacing={3}
      sx={{ alignItems: 'center', justifyContent: 'center', py: 12, px: 6 }}
    >
      <CircularProgress size={18} thickness={5} aria-hidden="true" />
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
    </Stack>
  )
}

// Full-screen loading before the app knows who is signed in, so no page flashes first.
export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <Stack
      sx={{
        minHeight: '100dvh',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
      }}
    >
      <BrandMark />
      <LoadingState label={label} />
    </Stack>
  )
}
