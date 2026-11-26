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
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { Link as RouterLink } from 'react-router-dom'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import { BarList, MetricTile, Section } from '../compensation/AnalyticsParts'
import { moneyFormat } from '../compensation/presentation'
import { getWorkforce, workforceKey, type WorkforceOverview } from './api'

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const wideCell = { display: { xs: 'none', sm: 'table-cell' } } as const
const twoColumns = {
  display: 'grid',
  gap: 5,
  gridTemplateColumns: {
    xs: 'minmax(0, 1fr)',
    md: 'repeat(2, minmax(0, 1fr))',
  },
} as const

function CompensationSummary({
  compensation,
  canAnalyze,
}: {
  compensation: NonNullable<WorkforceOverview['compensation']>
  canAnalyze: boolean
}) {
  const money = moneyFormat(compensation.currency)
  const tile = (label: string, value: typeof compensation.total) => (
    <MetricTile
      label={label}
      value={value === null ? '—' : money(value)}
      note={value === null ? 'No salaries recorded yet' : undefined}
    />
  )
  return (
    <Section
      title="Compensation"
      description={`Annual gross base salary across all employees, in ${compensation.currency}.`}
    >
      <Box sx={twoColumns}>
        {tile('Total annual payroll', compensation.total)}
        {tile('Average salary', compensation.average)}
      </Box>
      {canAnalyze && (
        <Box>
          <Button component={RouterLink} to="/compensation" variant="outlined">
            Analyze compensation
          </Button>
        </Box>
      )}
    </Section>
  )
}

function RecentEmployees({
  rows,
}: {
  rows: NonNullable<WorkforceOverview['recent_employees']>
}) {
  return (
    <Section title="Recently added" description="The latest employee records.">
      <TableContainer>
        <Table size="small" aria-label="Recently added employees">
          <TableHead sx={{ '& th': { fontWeight: 700 } }}>
            <TableRow>
              <TableCell scope="col">Name</TableCell>
              <TableCell scope="col">Job title</TableCell>
              <TableCell scope="col" sx={wideCell}>
                Country
              </TableCell>
              <TableCell scope="col" sx={wideCell}>
                Added
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((employee) => (
              <TableRow key={employee.id}>
                <TableCell
                  component="th"
                  scope="row"
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  <Link
                    component={RouterLink}
                    to={`/employees/${employee.id}`}
                    underline="hover"
                    sx={{ fontWeight: 700 }}
                  >
                    {employee.full_name}
                  </Link>
                </TableCell>
                <TableCell sx={{ overflowWrap: 'anywhere' }}>
                  {employee.job_title.name}
                </TableCell>
                <TableCell sx={wideCell}>{employee.country_name}</TableCell>
                <TableCell sx={wideCell}>
                  {date.format(new Date(employee.created_at))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Section>
  )
}

function Overview({
  data,
  user,
}: {
  data: WorkforceOverview
  user: AuthenticatedUser
}) {
  const empty = data.total_employees === 0
  return (
    <Stack spacing={5}>
      <Box
        sx={{
          display: 'grid',
          gap: { xs: 3, sm: 4 },
          gridTemplateColumns: {
            xs: 'repeat(2, minmax(0, 1fr))',
            lg: 'repeat(4, minmax(0, 1fr))',
          },
        }}
      >
        <MetricTile
          label="Total employees"
          value={data.total_employees.toLocaleString()}
        />
        <MetricTile
          label="Active employees"
          value={data.active_employees.toLocaleString()}
        />
        <MetricTile label="Countries" value={data.countries.toLocaleString()} />
        <MetricTile
          label="Departments"
          value={data.departments.toLocaleString()}
        />
      </Box>
      {empty ? (
        <Paper variant="outlined" sx={{ p: { xs: 5, sm: 8 } }}>
          <Stack spacing={3} sx={{ alignItems: 'flex-start' }}>
            <Typography component="h2" variant="h6">
              Your workforce overview starts here
            </Typography>
            <Typography color="text.secondary">
              No employees have been added yet.
            </Typography>
            {hasPermission(user, 'employees.create') && (
              <Button
                component={RouterLink}
                to="/employees/new"
                variant="contained"
              >
                Add employee
              </Button>
            )}
          </Stack>
        </Paper>
      ) : (
        <Box sx={twoColumns}>
          <Section
            title="Employees by country"
            description="Top 10 countries by headcount."
          >
            <BarList
              label="Employees by country"
              empty="No countries recorded."
              items={data.by_country.map((row) => ({
                key: row.country_code,
                label: row.country_name,
                value: row.employee_count.toLocaleString(),
                amount: row.employee_count,
              }))}
            />
          </Section>
          <Section title="Employees by department">
            <BarList
              label="Employees by department"
              empty="No departments recorded."
              items={data.by_department.map((row) => ({
                key: String(row.department?.id ?? 'none'),
                label: row.department?.name ?? 'No department',
                value: row.employee_count.toLocaleString(),
                amount: row.employee_count,
              }))}
            />
          </Section>
        </Box>
      )}
      {data.compensation && (
        <CompensationSummary
          compensation={data.compensation}
          canAnalyze={hasPermission(user, 'analytics.compensation.read')}
        />
      )}
      {data.recent_employees && data.recent_employees.length > 0 && (
        <RecentEmployees rows={data.recent_employees} />
      )}
    </Stack>
  )
}

export default function DashboardPage({ user }: { user: AuthenticatedUser }) {
  const overview = useQuery({
    queryKey: workforceKey,
    queryFn: ({ signal }) => getWorkforce(signal),
    retry: false,
  })

  return (
    <Stack spacing={7}>
      <Stack spacing={3}>
        <Typography variant="h1" component="h1">
          Dashboard
        </Typography>
        <Typography color="text.secondary">
          Workforce overview for{' '}
          {user.organization?.name ?? 'your organization'}.
        </Typography>
      </Stack>
      {overview.isPending && (
        <Typography role="status">Loading workforce overview…</Typography>
      )}
      {overview.isError && (
        <RequestError
          error={overview.error}
          onRetry={() => void overview.refetch()}
          loading={overview.isFetching}
          resource="workforce"
        />
      )}
      {overview.data && <Overview data={overview.data} user={user} />}
    </Stack>
  )
}
