import { Box, Button, Paper, Stack, TextField, Typography } from '@mui/material'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import { registrationOptions } from '../onboarding/api'
import { BarList, MetricTile, Section } from './AnalyticsParts'
import {
  compensationKey,
  employmentStatuses,
  employmentTypes,
  filterNames,
  getCompensation,
  listClassifications,
  type Classification,
  type CompensationFilters,
  type CompensationReport,
  type FilterName,
} from './api'
import { moneyFormat, plural } from './presentation'
import SalaryDistribution from './SalaryDistribution'
import { LoadingState } from '../../app/Loading'

const noSalary = 'No salaries in this selection'

function FilterSelect({
  name,
  label,
  allLabel,
  value,
  options,
  onChange,
}: {
  name: FilterName
  label: string
  allLabel: string
  value: string
  options: readonly (readonly [string, string])[]
  onChange: (name: FilterName, value: string) => void
}) {
  return (
    <TextField
      id={`compensation-${name}`}
      label={label}
      select
      size="small"
      value={value}
      onChange={(event) => onChange(name, event.target.value)}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
      sx={{ minWidth: 0 }}
    >
      <option value="">{allLabel}</option>
      {options.map(([optionValue, optionLabel]) => (
        <option key={optionValue} value={optionValue}>
          {optionLabel}
        </option>
      ))}
    </TextField>
  )
}

function useClassifications(
  kind: 'job_titles' | 'departments',
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['classifications', kind],
    queryFn: ({ signal }) => listClassifications(kind, signal),
    enabled,
    retry: false,
  })
}

const asOptions = (rows: Classification[] | undefined) =>
  (rows ?? []).map((row) => [String(row.id), row.name] as const)

function Metrics({ report }: { report: CompensationReport }) {
  const money = moneyFormat(report.currency)
  const tile = (label: string, value: CompensationReport['minimum']) => (
    <MetricTile
      label={label}
      value={value === null ? '—' : money(value)}
      note={value === null ? noSalary : undefined}
    />
  )
  return (
    <Box
      sx={{
        display: 'grid',
        gap: { xs: 3, sm: 4 },
        gridTemplateColumns: {
          xs: 'repeat(2, minmax(0, 1fr))',
          md: 'repeat(3, minmax(0, 1fr))',
          xl: 'repeat(6, minmax(0, 1fr))',
        },
      }}
    >
      <MetricTile
        label="Employees"
        value={report.employee_count.toLocaleString()}
      />
      {tile('Minimum', report.minimum)}
      {tile('Maximum', report.maximum)}
      {tile('Average', report.average)}
      {tile('Median', report.median)}
      {tile('Total annual payroll', report.total)}
    </Box>
  )
}

function Results({
  report,
  filtered,
  clear,
}: {
  report: CompensationReport
  filtered: boolean
  clear: ReactNode
}) {
  const money = moneyFormat(report.currency)
  if (report.employee_count === 0)
    return (
      <Paper variant="outlined" sx={{ p: { xs: 5, sm: 8 } }}>
        <Stack spacing={3} sx={{ alignItems: 'flex-start' }}>
          <Typography component="h2" variant="h6">
            {filtered
              ? 'No employees match these filters'
              : 'No salaries recorded yet'}
          </Typography>
          <Typography color="text.secondary">
            {filtered
              ? 'Change or clear the filters to analyze a wider population.'
              : 'Results appear here after employees are added with an annual gross base salary.'}
          </Typography>
          {filtered && clear}
        </Stack>
      </Paper>
    )

  return (
    <>
      <Section
        title="Salary distribution"
        description="Employees grouped into equal salary ranges for this selection."
      >
        <SalaryDistribution report={report} />
      </Section>
      <Box
        sx={{
          display: 'grid',
          gap: 5,
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: 'repeat(2, minmax(0, 1fr))',
          },
        }}
      >
        <Section
          title="Highest average by country"
          description="Top 10 countries in this selection."
        >
          <BarList
            label="Highest average salary by country"
            empty="No countries to compare."
            items={report.by_country.map((row) => ({
              key: row.country_code,
              label: row.country_name,
              value: money(row.average),
              detail: plural(row.employee_count, 'employee'),
              amount: Number(row.average),
            }))}
          />
        </Section>
        <Section
          title="Highest average by job title"
          description="Top 10 job titles in this selection."
        >
          <BarList
            label="Highest average salary by job title"
            empty="No job titles to compare."
            items={report.by_job_title.map((row) => ({
              key: String(row.job_title.id),
              label: row.job_title.name,
              value: money(row.average),
              detail: plural(row.employee_count, 'employee'),
              amount: Number(row.average),
            }))}
          />
        </Section>
      </Box>
    </>
  )
}

export default function CompensationPage({
  user,
}: {
  user: AuthenticatedUser
}) {
  const [params, setParams] = useSearchParams()
  const pending = useRef<URLSearchParams | null>(null)
  useEffect(() => {
    pending.current = null
  }, [params])
  const filters = Object.fromEntries(
    filterNames.map((name) => [name, params.get(name) ?? '']),
  ) as CompensationFilters
  const filtered = filterNames.some((name) => filters[name])
  const canReadClassifications = hasPermission(user, 'classifications.read')

  const report = useQuery({
    queryKey: [...compensationKey, filters],
    queryFn: ({ signal }) => getCompensation(filters, signal),
    placeholderData: keepPreviousData,
    retry: false,
  })
  const options = useQuery({
    queryKey: ['registration-options'],
    queryFn: ({ signal }) => registrationOptions(signal),
    retry: false,
  })
  const jobTitles = useClassifications('job_titles', canReadClassifications)
  const departments = useClassifications('departments', canReadClassifications)

  const countries = (options.data?.countries ?? []).map(
    (country) => [country.code, country.name] as const,
  )
  const countryName =
    countries.find(([code]) => code === filters.country_code)?.[1] ??
    filters.country_code
  const jobTitleName =
    jobTitles.data?.find((row) => String(row.id) === filters.job_title_id)
      ?.name ?? (filters.job_title_id ? 'Selected job title' : '')
  const selection = `${jobTitleName || 'All employees'} in ${
    countryName || 'all countries'
  }`
  const statusLabel =
    employmentStatuses.find(
      ([value]) => value === filters.employment_status,
    )?.[1] ?? 'All employment statuses'

  function change(name: FilterName, value: string) {
    // Router updates commit later, so build on the newest pending params, not this render's.
    const latest = pending.current ?? params
    const next = new URLSearchParams()
    for (const key of filterNames) {
      const current = key === name ? value : (latest.get(key) ?? '')
      if (current) next.set(key, current)
    }
    pending.current = next
    setParams(next, { replace: true })
  }

  const clear = (
    <Button
      variant="outlined"
      onClick={() => {
        pending.current = new URLSearchParams()
        setParams({}, { replace: true })
      }}
    >
      Clear filters
    </Button>
  )

  return (
    <Stack spacing={7}>
      <Stack spacing={3}>
        <Typography variant="h1" component="h1">
          Compensation
        </Typography>
        <Typography color="text.secondary" sx={{ maxWidth: 720 }}>
          Choose a country to see its minimum, maximum, and average salary. Add
          a job title to see the average for that role in the country.
        </Typography>
      </Stack>
      <Paper
        variant="outlined"
        role="search"
        aria-label="Compensation filters"
        sx={{ p: { xs: 4, sm: 5 }, minWidth: 0 }}
      >
        <Box
          sx={{
            display: 'grid',
            gap: 4,
            alignItems: 'center',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              sm: 'repeat(2, minmax(0, 1fr))',
              lg: 'repeat(5, minmax(0, 1fr))',
            },
          }}
        >
          <FilterSelect
            name="country_code"
            label="Country"
            allLabel="All countries"
            value={filters.country_code}
            options={countries}
            onChange={change}
          />
          {jobTitles.data && (
            <FilterSelect
              name="job_title_id"
              label="Job title"
              allLabel="All job titles"
              value={filters.job_title_id}
              options={asOptions(jobTitles.data)}
              onChange={change}
            />
          )}
          {departments.data && (
            <FilterSelect
              name="department_id"
              label="Department"
              allLabel="All departments"
              value={filters.department_id}
              options={asOptions(departments.data)}
              onChange={change}
            />
          )}
          <FilterSelect
            name="employment_status"
            label="Employment status"
            allLabel="All statuses"
            value={filters.employment_status}
            options={employmentStatuses}
            onChange={change}
          />
          <FilterSelect
            name="employment_type"
            label="Employment type"
            allLabel="All types"
            value={filters.employment_type}
            options={employmentTypes}
            onChange={change}
          />
        </Box>
        {filtered && report.data?.employee_count !== 0 && (
          <Box sx={{ mt: 4 }}>{clear}</Box>
        )}
      </Paper>
      {report.isPending && <LoadingState label="Loading compensation…" />}
      {report.isError && (
        <RequestError
          error={report.error}
          onRetry={() => void report.refetch()}
          loading={report.isFetching}
          resource="compensation"
        />
      )}
      {report.data && !report.isError && (
        <Stack spacing={5} aria-busy={report.isFetching}>
          <Box aria-live="polite">
            <Typography component="h2" variant="h4">
              {selection}
            </Typography>
            <Typography color="text.secondary">
              Annual gross base salary in {report.data.currency} · {statusLabel}{' '}
              · {plural(report.data.employee_count, 'employee')}
            </Typography>
          </Box>
          <Metrics report={report.data} />
          <Results report={report.data} filtered={filtered} clear={clear} />
        </Stack>
      )}
    </Stack>
  )
}
