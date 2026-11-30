import { Box, Chip } from '@mui/material'
import { tones } from './theme'

export type Tone = keyof typeof tones

export default function StatusBadge({
  tone,
  label,
}: {
  tone: Tone
  label: string
}) {
  return (
    <Chip
      size="small"
      variant="outlined"
      label={label}
      icon={
        <Box
          component="span"
          aria-hidden
          sx={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            bgcolor: 'currentColor',
          }}
        />
      }
      sx={{
        ...tones[tone],
        '& .MuiChip-icon': { color: 'inherit', ml: 2, mr: -0.5 },
      }}
    />
  )
}
