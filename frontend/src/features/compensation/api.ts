import { readData, request } from '../../app/api'

export const employmentTypes = [
  ['full_time', 'Full-time'],
  ['part_time', 'Part-time'],
  ['contractor', 'Contractor'],
  ['temporary', 'Temporary'],
] as const

export const employmentStatuses = [
  ['active', 'Active'],
  ['inactive', 'Inactive'],
  ['terminated', 'Terminated'],
] as const

export const filterNames = [
  'country_code',
  'job_title_id',
  'department_id',
  'employment_type',
  'employment_status',
] as const

export type FilterName = (typeof filterNames)[number]
export type CompensationFilters = Record<FilterName, string>

/** A decimal string such as "85000.00", rounded by the server. */
export type Money = `${number}`

export type CompensationReport = {
  currency: string
  employee_count: number
  minimum: Money | null
  maximum: Money | null
  average: Money | null
  median: Money | null
  total: Money | null
  distribution: { lower: Money; upper: Money; count: number }[]
  by_country: {
    country_code: string
    country_name: string
    employee_count: number
    average: Money
  }[]
  by_job_title: {
    job_title: { id: number; name: string }
    employee_count: number
    average: Money
  }[]
}

export type Classification = { id: number; name: string }

export const compensationKey = ['analytics', 'compensation'] as const

export function toQuery(filters: CompensationFilters) {
  const params = new URLSearchParams()
  for (const name of filterNames)
    if (filters[name]) params.set(name, filters[name])
  return params.toString()
}

export async function getCompensation(
  filters: CompensationFilters,
  signal: AbortSignal,
) {
  const query = toQuery(filters)
  return readData<CompensationReport>(
    await request('/analytics/compensation' + (query ? '?' + query : ''), {
      signal,
    }),
  )
}

export async function listClassifications(
  kind: 'job_titles' | 'departments',
  signal: AbortSignal,
) {
  return readData<Classification[]>(await request('/' + kind, { signal }))
}
