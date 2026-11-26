import {
  Box,
  Button,
  Link,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import {
  listOrganizations,
  organizationsKey,
  organizationStatuses,
  statusLabels,
  type OrganizationFilters,
} from './api'
import OrganizationStatus from './OrganizationStatus'
import PlatformRequestError from './PlatformRequestError'

const initial: OrganizationFilters = { query: '', status: '', page: 1 }
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const wideCell = { display: { xs: 'none', md: 'table-cell' } } as const

export default function OrganizationsPage() {
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(initial)
  const query = useQuery({
    queryKey: [...organizationsKey, filters],
    queryFn: ({ signal }) => listOrganizations(filters, signal),
    retry: false,
  })
  const filtered = Boolean(filters.query || filters.status)
  const rows = query.data?.data
  const pagination = query.data?.meta

  function clearFilters() {
    setSearch('')
    setFilters(initial)
  }

  return (
    <Stack spacing={7}>
      <Stack spacing={3}>
        <Typography variant="h1" component="h1">
          Organizations
        </Typography>
        <Typography color="text.secondary">
          Review registrations and manage organization access.
        </Typography>
      </Stack>
      <Paper variant="outlined" sx={{ minWidth: 0, overflow: 'hidden' }}>
        <Box
          component="form"
          role="search"
          onSubmit={(event) => {
            event.preventDefault()
            setFilters({ ...filters, query: search.trim(), page: 1 })
          }}
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr) auto',
              sm: 'minmax(0, 420px) auto minmax(150px, 1fr)',
            },
            gap: 4,
            p: { xs: 4, sm: 5 },
            alignItems: 'center',
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <TextField
            label="Search organizations"
            id="organization-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 150 } }}
            size="small"
            sx={{ minWidth: 0 }}
          />
          <Button variant="outlined" type="submit">
            Search
          </Button>
          <TextField
            id="organization-status-filter"
            label="Status"
            select
            size="small"
            value={filters.status}
            onChange={(event) =>
              setFilters({
                ...filters,
                status: event.target.value as OrganizationFilters['status'],
                page: 1,
              })
            }
            slotProps={{
              select: { native: true },
              inputLabel: { shrink: true },
            }}
            sx={{
              gridColumn: { xs: '1 / -1', sm: 'auto' },
              width: { sm: 150 },
            }}
          >
            <option value="">All statuses</option>
            {organizationStatuses.map((status) => (
              <option key={status} value={status}>
                {statusLabels[status]}
              </option>
            ))}
          </TextField>
        </Box>
        {query.isPending && (
          <Typography sx={{ p: 6 }} role="status">
            Loading organizations…
          </Typography>
        )}
        {query.isError && (
          <Box sx={{ p: 6 }}>
            <PlatformRequestError
              error={query.error}
              onRetry={() => void query.refetch()}
              loading={query.isFetching}
            />
          </Box>
        )}
        {rows && rows.length === 0 && (
          <Stack
            spacing={3}
            sx={{ p: { xs: 5, sm: 8 }, alignItems: 'flex-start' }}
          >
            <Typography component="h2" variant="h6">
              {filtered
                ? 'No organizations match these filters'
                : 'No organizations yet'}
            </Typography>
            <Typography color="text.secondary">
              {filtered
                ? 'Try a different name or status.'
                : 'New registrations will appear here.'}
            </Typography>
            {filtered && (
              <Button variant="outlined" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </Stack>
        )}
        {rows && rows.length > 0 && (
          <TableContainer>
            <Table
              aria-label="Organizations"
              sx={{ '& th, & td': { px: { xs: 3, sm: 5 } } }}
            >
              <TableHead
                sx={{
                  bgcolor: 'background.default',
                  '& th': { fontWeight: 700 },
                }}
              >
                <TableRow>
                  <TableCell scope="col">Organization</TableCell>
                  <TableCell scope="col" sx={wideCell}>
                    Country
                  </TableCell>
                  <TableCell scope="col" sx={wideCell}>
                    Industry
                  </TableCell>
                  <TableCell scope="col" sx={wideCell}>
                    Currency
                  </TableCell>
                  <TableCell scope="col">Status</TableCell>
                  <TableCell scope="col" sx={wideCell}>
                    Registered
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} hover>
                    <TableCell
                      component="th"
                      scope="row"
                      sx={{ overflowWrap: 'anywhere' }}
                    >
                      <Link
                        component={RouterLink}
                        to={String(row.id)}
                        underline="hover"
                        sx={{ fontWeight: 700 }}
                      >
                        {row.name}
                      </Link>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ display: { xs: 'block', md: 'none' } }}
                      >
                        {row.country_name} · {row.reporting_currency}
                      </Typography>
                    </TableCell>
                    <TableCell sx={wideCell}>{row.country_name}</TableCell>
                    <TableCell sx={wideCell}>{row.industry}</TableCell>
                    <TableCell sx={wideCell}>
                      {row.reporting_currency}
                    </TableCell>
                    <TableCell>
                      <OrganizationStatus status={row.status} />
                    </TableCell>
                    <TableCell sx={wideCell}>
                      {date.format(new Date(row.created_at))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {pagination && pagination.total_count > 0 && (
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={3}
            sx={{
              alignItems: { xs: 'flex-start', sm: 'center' },
              justifyContent: 'space-between',
              p: { xs: 4, sm: 5 },
            }}
          >
            <Typography role="status" variant="body2" color="text.secondary">
              {pagination.total_pages > 1 &&
                `Page ${pagination.page} of ${pagination.total_pages} · `}
              {pagination.total_count}{' '}
              {pagination.total_count === 1 ? 'organization' : 'organizations'}
            </Typography>
            {pagination.total_pages > 1 && (
              <Stack direction="row" spacing={2}>
                <Button
                  aria-label="Previous page"
                  variant="outlined"
                  size="small"
                  disabled={filters.page <= 1}
                  onClick={() =>
                    setFilters({ ...filters, page: filters.page - 1 })
                  }
                >
                  Previous
                </Button>
                <Button
                  aria-label="Next page"
                  variant="outlined"
                  size="small"
                  disabled={filters.page >= pagination.total_pages}
                  onClick={() =>
                    setFilters({ ...filters, page: filters.page + 1 })
                  }
                >
                  Next
                </Button>
              </Stack>
            )}
          </Stack>
        )}
      </Paper>
    </Stack>
  )
}
