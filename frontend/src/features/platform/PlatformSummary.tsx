import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined'
import BlockOutlined from '@mui/icons-material/BlockOutlined'
import GroupsOutlined from '@mui/icons-material/GroupsOutlined'
import HourglassEmptyOutlined from '@mui/icons-material/HourglassEmptyOutlined'
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined'
import { Box } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { MetricTile } from '../compensation/AnalyticsParts'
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
  const tiles: [string, number, ReactNode][] = [
    ['Awaiting approval', organizations.pending, <HourglassEmptyOutlined />],
    ['Active organizations', organizations.active, <ApartmentOutlined />],
    ['Suspended', organizations.suspended, <BlockOutlined />],
    ['Team members', members, <GroupsOutlined />],
    ['Employees', employees, <PeopleAltOutlined />],
  ]

  return (
    <Box
      component="section"
      aria-label="Platform summary"
      sx={{
        display: 'grid',
        gap: 4,
        gridTemplateColumns: {
          xs: 'repeat(2, minmax(0, 1fr))',
          md: 'repeat(5, minmax(0, 1fr))',
        },
      }}
    >
      {tiles.map(([label, value, icon]) => (
        <MetricTile
          key={label}
          label={label}
          value={count.format(value)}
          icon={icon}
        />
      ))}
    </Box>
  )
}
