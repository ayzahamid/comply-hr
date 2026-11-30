import MoreHoriz from '@mui/icons-material/MoreHoriz'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import {
  Alert,
  Avatar,
  Box,
  Button,
  IconButton,
  InputAdornment,
  Link,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { initials } from '../../app/initials'
import PaginationBar from '../../app/PaginationBar'
import { brand } from '../../app/theme'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import {
  employmentStatuses,
  employmentStatusLabels,
  employmentTypes,
  employmentTypeLabels,
  employeesKey,
  facetKeys,
  formatDate,
  formatMoney,
  listEmployees,
  sortKeys,
  type Direction,
  type Employee,
  type EmployeeQuery,
  type FacetKey,
  type SortKey,
} from './api'
import DeleteEmployeeDialog from './DeleteEmployeeDialog'
import EmployeeStatusChip from './EmployeeStatusChip'
import { useEmployeeOptions } from './form'
import { visuallyHidden } from '../../app/visuallyHidden'

type ViewState = Omit<EmployeeQuery, 'q'>

const facetPatterns: Record<FacetKey, RegExp> = {
  country_code: /^[A-Z]{2}$/,
  job_title_id: /^[1-9]\d*$/,
  department_id: /^[1-9]\d*$/,
  employment_status: new RegExp(`^(${employmentStatuses.join('|')})$`),
  employment_type: new RegExp(`^(${employmentTypes.join('|')})$`),
}

// Only allowlisted, non-identifying values are read from or written to the URL.
function readState(params: URLSearchParams, canSortSalary: boolean) {
  const state: ViewState = {}
  for (const key of facetKeys) {
    const value = params.get(key)
    if (value && facetPatterns[key].test(value)) state[key] = value
  }
  const page = Number(params.get('page'))
  if (Number.isInteger(page) && page > 1) state.page = page
  const sort = params.get('sort') as SortKey | null
  if (sort && sortKeys.includes(sort) && (sort !== 'salary' || canSortSalary))
    state.sort = sort
  if (state.sort && params.get('direction') === 'desc') state.direction = 'desc'
  return state
}

function writeState(state: ViewState) {
  const params = new URLSearchParams()
  for (const key of facetKeys) {
    const value = state[key]
    if (value) params.set(key, value)
  }
  if (state.page && state.page > 1) params.set('page', String(state.page))
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('direction', state.direction ?? 'asc')
  }
  return params
}

const hiddenBelow = (breakpoint: 'sm' | 'lg' | 'xl') =>
  ({ display: { xs: 'none', [breakpoint]: 'table-cell' } }) as const

const stickyName = {
  position: { xs: 'sticky', sm: 'static' },
  left: 0,
  zIndex: 1,
  bgcolor: 'background.paper',
  borderRight: { xs: 1, sm: 0 },
  borderRightColor: 'divider',
} as const

function FacetSelect({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <TextField
      id={id}
      label={label}
      select
      size="small"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
      sx={{ minWidth: 0 }}
    >
      {children}
    </TextField>
  )
}

export default function EmployeesPage({ user }: { user: AuthenticatedUser }) {
  const canSalary = hasPermission(user, 'compensation.read')
  const canCreate = hasPermission(user, 'employees.create')
  const canEdit = hasPermission(user, 'employees.update_general')
  const canDelete = hasPermission(user, 'employees.delete')
  const canClassify = hasPermission(user, 'classifications.read')
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const pending = useRef<URLSearchParams | null>(null)
  useEffect(() => {
    pending.current = null
  }, [params])
  const state = readState(params, canSalary)
  const serialized = writeState(state).toString()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState(
    () => (location.state as { notice?: string } | null)?.notice ?? '',
  )
  const [menu, setMenu] = useState<{ anchor: HTMLElement; row: Employee }>()
  const [deleting, setDeleting] = useState<Employee>()
  const { countries, jobTitles, departments } = useEmployeeOptions(canClassify)

  useEffect(() => {
    // Drop free text and unsupported values from shared links.
    if (params.toString() !== serialized)
      setParams(new URLSearchParams(serialized), { replace: true })
  }, [params, serialized, setParams])

  const request: EmployeeQuery = { ...state, q: query || undefined }
  const list = useQuery({
    queryKey: [...employeesKey, 'list', { canSalary }, request],
    queryFn: ({ signal }) => listEmployees(request, signal),
    placeholderData: keepPreviousData,
    retry: false,
  })
  const rows = list.data?.data
  const filtered = Boolean(query) || facetKeys.some((key) => state[key])

  // Router updates commit later, so build on the newest pending params, not this render's.
  const latest = () =>
    pending.current ? readState(pending.current, canSalary) : state

  function update(changes: ViewState) {
    setNotice('')
    const next = writeState({ ...latest(), page: undefined, ...changes })
    pending.current = next
    setParams(next)
  }

  function sortBy(key: SortKey) {
    const current = latest()
    const active = (current.sort ?? 'name') === key
    const direction: Direction =
      active && (current.direction ?? 'asc') === 'asc' ? 'desc' : 'asc'
    update({ sort: key, direction })
  }

  function clearFilters() {
    setSearch('')
    setQuery('')
    update(Object.fromEntries(facetKeys.map((key) => [key, undefined])))
  }

  function sortHeader(key: SortKey, label: string) {
    const active = (state.sort ?? 'name') === key
    const direction = active ? (state.direction ?? 'asc') : 'asc'
    return (
      <TableSortLabel
        active={active}
        direction={direction}
        onClick={() => sortBy(key)}
      >
        {label}
      </TableSortLabel>
    )
  }

  const ariaSort = (key: SortKey) =>
    (state.sort ?? 'name') === key
      ? state.direction === 'desc'
        ? 'descending'
        : 'ascending'
      : undefined

  return (
    <Stack spacing={7}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={4}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'flex-end' },
          justifyContent: 'space-between',
        }}
      >
        <Stack spacing={3}>
          <Typography variant="h1" component="h1">
            Employees
          </Typography>
          <Typography color="text.secondary">
            Search and review the people employed by your organization.
          </Typography>
        </Stack>
        {canCreate && (
          <Button
            component={RouterLink}
            to="/employees/new"
            variant="contained"
            sx={{ flexShrink: 0 }}
          >
            Add employee
          </Button>
        )}
      </Stack>
      {notice && (
        <Alert severity="success" role="status">
          {notice}
        </Alert>
      )}
      <Paper variant="outlined" sx={{ minWidth: 0, overflow: 'hidden' }}>
        <Stack
          spacing={4}
          sx={{ p: { xs: 4, sm: 5 }, borderBottom: 1, borderColor: 'divider' }}
        >
          <Box
            component="form"
            role="search"
            onSubmit={(event) => {
              event.preventDefault()
              setQuery(search.trim())
              update({})
            }}
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'minmax(0, 1fr) auto',
                sm: 'minmax(0, 420px) auto',
              },
              justifyContent: 'start',
              gap: 3,
              alignItems: 'center',
            }}
          >
            <TextField
              label="Search employees"
              id="employee-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name or employee code"
              slotProps={{
                htmlInput: { maxLength: 150 },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchOutlined fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
              size="small"
              sx={{ minWidth: 0 }}
            />
            <Button variant="outlined" type="submit">
              Search
            </Button>
          </Box>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(176px, 1fr))',
              gap: 3,
            }}
          >
            <FacetSelect
              id="employee-country-filter"
              label="Country"
              value={state.country_code ?? ''}
              onChange={(value) => update({ country_code: value })}
            >
              <option value="">All countries</option>
              {countries.data?.countries.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name}
                </option>
              ))}
            </FacetSelect>
            {canClassify && (
              <FacetSelect
                id="employee-job-title-filter"
                label="Job title"
                value={state.job_title_id ?? ''}
                onChange={(value) => update({ job_title_id: value })}
              >
                <option value="">All job titles</option>
                {jobTitles.data?.map((title) => (
                  <option key={title.id} value={title.id}>
                    {title.name}
                  </option>
                ))}
              </FacetSelect>
            )}
            {canClassify && (
              <FacetSelect
                id="employee-department-filter"
                label="Department"
                value={state.department_id ?? ''}
                onChange={(value) => update({ department_id: value })}
              >
                <option value="">All departments</option>
                {departments.data?.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </FacetSelect>
            )}
            <FacetSelect
              id="employee-status-filter"
              label="Employment status"
              value={state.employment_status ?? ''}
              onChange={(value) => update({ employment_status: value })}
            >
              <option value="">All statuses</option>
              {employmentStatuses.map((status) => (
                <option key={status} value={status}>
                  {employmentStatusLabels[status]}
                </option>
              ))}
            </FacetSelect>
            <FacetSelect
              id="employee-type-filter"
              label="Employment type"
              value={state.employment_type ?? ''}
              onChange={(value) => update({ employment_type: value })}
            >
              <option value="">All types</option>
              {employmentTypes.map((type) => (
                <option key={type} value={type}>
                  {employmentTypeLabels[type]}
                </option>
              ))}
            </FacetSelect>
          </Box>
          {filtered && (
            <Box>
              <Button size="small" onClick={clearFilters}>
                Clear filters
              </Button>
            </Box>
          )}
        </Stack>
        {list.isPending && (
          <Typography sx={{ p: 6 }} role="status">
            Loading employees…
          </Typography>
        )}
        {list.isError && (
          <Box sx={{ p: 6 }}>
            <RequestError
              error={list.error}
              onRetry={() => void list.refetch()}
              loading={list.isFetching}
              resource="employee"
            />
          </Box>
        )}
        {rows?.length === 0 && (
          <Stack
            spacing={3}
            sx={{ p: { xs: 5, sm: 8 }, alignItems: 'flex-start' }}
          >
            {filtered ? (
              <Typography component="h2" variant="h6">
                No employees match these filters
              </Typography>
            ) : state.page ? (
              <>
                <Typography component="h2" variant="h6">
                  This page has no employees
                </Typography>
                <Button variant="outlined" onClick={() => update({})}>
                  Go to the first page
                </Button>
              </>
            ) : (
              <>
                <Typography component="h2" variant="h6">
                  No employees yet
                </Typography>
                <Typography color="text.secondary">
                  {canCreate
                    ? 'Add your first employee to start the directory.'
                    : 'Employees added to your organization will appear here.'}
                </Typography>
              </>
            )}
          </Stack>
        )}
        {rows && rows.length > 0 && (
          <TableContainer aria-busy={list.isFetching}>
            <Table aria-label="Employees">
              <TableHead>
                <TableRow>
                  <TableCell
                    scope="col"
                    aria-sort={ariaSort('name')}
                    sx={{ ...stickyName, bgcolor: brand.subtle }}
                  >
                    {sortHeader('name', 'Employee')}
                  </TableCell>
                  <TableCell scope="col" sx={hiddenBelow('sm')}>
                    Job title
                  </TableCell>
                  <TableCell scope="col" sx={hiddenBelow('lg')}>
                    Department
                  </TableCell>
                  <TableCell
                    scope="col"
                    aria-sort={ariaSort('country')}
                    sx={hiddenBelow('sm')}
                  >
                    {sortHeader('country', 'Country')}
                  </TableCell>
                  <TableCell scope="col">Status</TableCell>
                  <TableCell scope="col" sx={hiddenBelow('lg')}>
                    Type
                  </TableCell>
                  <TableCell
                    scope="col"
                    aria-sort={ariaSort('hire_date')}
                    sx={hiddenBelow('xl')}
                  >
                    {sortHeader('hire_date', 'Hired')}
                  </TableCell>
                  {canSalary && (
                    <TableCell
                      scope="col"
                      align="right"
                      aria-sort={ariaSort('salary')}
                    >
                      {sortHeader('salary', 'Salary')}
                    </TableCell>
                  )}
                  <TableCell
                    scope="col"
                    align="right"
                    sx={{ position: 'relative' }}
                  >
                    <Box component="span" sx={visuallyHidden}>
                      Actions
                    </Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} hover>
                    <TableCell
                      component="th"
                      scope="row"
                      sx={{
                        ...stickyName,
                        minWidth: 200,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      <Stack
                        direction="row"
                        spacing={3}
                        sx={{ alignItems: 'center' }}
                      >
                        <Avatar
                          aria-hidden
                          sx={{
                            width: 32,
                            height: 32,
                            display: { xs: 'none', sm: 'flex' },
                          }}
                        >
                          {initials(row.full_name)}
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Link
                            component={RouterLink}
                            to={`/employees/${row.id}`}
                            color="text.primary"
                            sx={{ fontWeight: 600 }}
                          >
                            {row.full_name}
                          </Link>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{
                              display: 'block',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {row.employee_code}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: { xs: 'block', sm: 'none' } }}
                          >
                            {row.job_title.name} · {row.country_name}
                          </Typography>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell sx={hiddenBelow('sm')}>
                      {row.job_title.name}
                    </TableCell>
                    <TableCell sx={hiddenBelow('lg')}>
                      {row.department?.name ?? (
                        <Typography variant="body2" color="text.secondary">
                          None
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={hiddenBelow('sm')}>
                      {row.country_name}
                    </TableCell>
                    <TableCell>
                      <EmployeeStatusChip status={row.employment_status} />
                    </TableCell>
                    <TableCell
                      sx={{ ...hiddenBelow('lg'), whiteSpace: 'nowrap' }}
                    >
                      {employmentTypeLabels[row.employment_type]}
                    </TableCell>
                    <TableCell
                      sx={{ ...hiddenBelow('xl'), whiteSpace: 'nowrap' }}
                    >
                      {row.hire_date ? formatDate(row.hire_date) : '—'}
                    </TableCell>
                    {canSalary && (
                      <TableCell
                        align="right"
                        sx={{
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {row.annual_gross_base_salary && row.currency
                          ? formatMoney(
                              row.annual_gross_base_salary,
                              row.currency,
                            )
                          : '—'}
                      </TableCell>
                    )}
                    <TableCell align="right" sx={{ py: 0 }}>
                      <IconButton
                        size="small"
                        aria-label={`Actions for ${row.full_name}`}
                        aria-haspopup="menu"
                        aria-expanded={menu?.row.id === row.id}
                        onClick={(event) =>
                          setMenu({ anchor: event.currentTarget, row })
                        }
                      >
                        <MoreHoriz fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {list.data && (
          <PaginationBar
            meta={list.data.meta}
            noun={['employee', 'employees']}
            onPage={(page) => update({ page })}
          />
        )}
      </Paper>
      <Menu
        anchorEl={menu?.anchor}
        open={Boolean(menu)}
        onClose={() => setMenu(undefined)}
      >
        {menu && (
          <MenuItem component={RouterLink} to={`/employees/${menu.row.id}`}>
            View details
          </MenuItem>
        )}
        {menu && canEdit && (
          <MenuItem
            onClick={() =>
              navigate(`/employees/${menu.row.id}`, { state: { edit: true } })
            }
          >
            Edit details
          </MenuItem>
        )}
        {menu && canDelete && (
          <MenuItem
            sx={{ color: 'error.main' }}
            onClick={() => {
              setNotice('')
              setDeleting(menu.row)
              setMenu(undefined)
            }}
          >
            Delete
          </MenuItem>
        )}
      </Menu>
      {deleting && (
        <DeleteEmployeeDialog
          employee={deleting}
          onClose={() => setDeleting(undefined)}
          onDeleted={(message) => {
            setDeleting(undefined)
            setNotice(message)
          }}
        />
      )}
    </Stack>
  )
}
