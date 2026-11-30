import { Box, Paper, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { getOverview, overviewKey } from './api'

const count = new Intl.NumberFormat()

export default function PlatformSummary() {
  const query = useQuery({
    queryKey: overviewKey,
    queryFn: ({ signal }) => getOverview(signal),
    retry: false,
  })
  if (!query.data) return null
  const { organizations, members, employees } = query.data
  const tiles: [string, number][] = [
    ['Awaiting approval', organizations.pending],
    ['Active organizations', organizations.active],
    ['Suspended', organizations.suspended],
    ['Team members', members],
    ['Employees', employees],
  ]

  return (
    <Box
      component="section"
      aria-label="Platform summary"
      sx={{
        display: 'grid',
        gap: 3,
        gridTemplateColumns: {
          xs: 'repeat(2, minmax(0, 1fr))',
          md: 'repeat(5, minmax(0, 1fr))',
        },
      }}
    >
      {tiles.map(([label, value]) => (
        <Paper
          key={label}
          variant="outlined"
          role="group"
          aria-label={label}
          sx={{ p: { xs: 3, sm: 4 }, minWidth: 0 }}
        >
          <Typography variant="body2" color="text.secondary">
            {label}
          </Typography>
          <Typography
            sx={{
              fontSize: '1.5rem',
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {count.format(value)}
          </Typography>
        </Paper>
      ))}
    </Box>
  )
}
