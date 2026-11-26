import { Box, Paper, Typography } from '@mui/material'
import type { ReactNode } from 'react'

export default function DetailsPanel({
  title,
  rows,
}: {
  title: string
  rows: [string, ReactNode][]
}) {
  return (
    <Paper
      variant="outlined"
      component="section"
      sx={{ p: { xs: 5, sm: 7 }, minWidth: 0 }}
    >
      <Typography component="h2" variant="h6" sx={{ mb: 5 }}>
        {title}
      </Typography>
      <Box component="dl" sx={{ m: 0 }}>
        {rows.map(([label, value]) => (
          <Box
            key={label}
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'minmax(0, 2fr) minmax(0, 3fr)',
              },
              gap: 1.5,
              py: 3,
              borderTop: 1,
              borderColor: 'divider',
            }}
          >
            <Typography component="dt" variant="body2" color="text.secondary">
              {label}
            </Typography>
            <Typography
              component="dd"
              variant="body2"
              sx={{ m: 0, fontWeight: 600, overflowWrap: 'anywhere' }}
            >
              {value}
            </Typography>
          </Box>
        ))}
      </Box>
    </Paper>
  )
}
