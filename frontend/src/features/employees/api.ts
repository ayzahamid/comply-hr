import type { QueryClient } from '@tanstack/react-query'
import { mutate, readData, request } from '../../app/api'
import type { PageMeta } from '../../app/PaginationBar'
import { compensationKey } from '../compensation/api'
import { workforceKey } from '../dashboard/api'

type NamedRecord = { id: number; name: string }

export const employmentStatuses = ['active', 'inactive', 'terminated'] as const
export type EmploymentStatus = (typeof employmentStatuses)[number]
export const employmentStatusLabels = {
  active: 'Active',
  inactive: 'Inactive',
  terminated: 'Terminated',
} satisfies Record<EmploymentStatus, string>

export const employmentTypes = [
  'full_time',
  'part_time',
  'contractor',
  'temporary',
] as const
export type EmploymentType = (typeof employmentTypes)[number]
export const employmentTypeLabels = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contractor: 'Contractor',
  temporary: 'Temporary',
} satisfies Record<EmploymentType, string>

export type Employee = {
  id: number
  employee_code: string
  first_name: string
  last_name: string
  full_name: string
  work_email: string | null
  country_code: string
  country_name: string
  job_title: NamedRecord
  department: NamedRecord | null
  employment_type: EmploymentType
  employment_status: EmploymentStatus
  hire_date: string | null
  created_at: string
  updated_at: string
  // Present only with compensation.read.
  annual_gross_base_salary?: string
  currency?: string
}

export type EmployeePage = {
  data: Employee[]
  meta: PageMeta & { currency?: string }
}

export const sortKeys = [
  'name',
  'code',
  'country',
  'hire_date',
  'created_at',
  'salary',
] as const
export type SortKey = (typeof sortKeys)[number]
export type Direction = 'asc' | 'desc'

export const facetKeys = [
  'country_code',
  'job_title_id',
  'department_id',
  'employment_status',
  'employment_type',
] as const
export type FacetKey = (typeof facetKeys)[number]

export type EmployeeQuery = Partial<Record<FacetKey, string>> & {
  q?: string
  page?: number
  sort?: SortKey
  direction?: Direction
}

export const employeesKey = ['employees'] as const
export const employeeKey = (id: string) => [...employeesKey, 'detail', id]

export async function listEmployees(query: EmployeeQuery, signal: AbortSignal) {
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  for (const key of facetKeys) {
    const value = query[key]
    if (value) params.set(key, value)
  }
  if (query.page && query.page > 1) params.set('page', String(query.page))
  if (query.sort) {
    params.set('sort', query.sort)
    params.set('direction', query.direction ?? 'asc')
  }
  const search = params.toString()
  const response = await request('/employees' + (search ? '?' + search : ''), {
    signal,
  })
  return (await response.json()) as EmployeePage
}

export async function getEmployee(id: string, signal: AbortSignal) {
  return readData<Employee>(
    await request('/employees/' + encodeURIComponent(id), { signal }),
  )
}

export type GeneralFields = {
  first_name: string
  last_name: string
  work_email: string | null
  country_code: string
  job_title_id: number
  department_id: number | null
  employment_type: EmploymentType
  employment_status: EmploymentStatus
  hire_date: string | null
}

export type NewEmployee = GeneralFields & {
  employee_code: string
  annual_gross_base_salary: string
}

export async function createEmployee(employee: NewEmployee) {
  return readData<Employee>(await mutate('/employees', 'POST', employee))
}

export async function updateEmployee(id: number, fields: GeneralFields) {
  return readData<Employee>(
    await mutate('/employees/' + String(id), 'PATCH', fields),
  )
}

export async function updateCompensation(
  id: number,
  annual_gross_base_salary: string,
) {
  return readData<Employee>(
    await mutate('/employees/' + String(id) + '/compensation', 'PATCH', {
      annual_gross_base_salary,
    }),
  )
}

export async function deleteEmployee(id: number) {
  await mutate('/employees/' + String(id), 'DELETE')
}

// Employee and classification writes change directory rows, classification
// counts and every analytics figure, so open pages refetch all of them.
export function refreshWorkforceData(client: QueryClient) {
  void client.invalidateQueries({
    queryKey: employeesKey,
    predicate: (query) => query.queryKey[1] !== 'detail',
  })
  void client.invalidateQueries({ queryKey: ['classifications'] })
  void client.invalidateQueries({ queryKey: compensationKey })
  void client.invalidateQueries({ queryKey: workforceKey })
}

export const currencyScale = (currency: string | null | undefined) =>
  currency === 'JPY' ? 0 : 2

export function formatMoney(amount: string, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: currencyScale(currency),
    maximumFractionDigits: currencyScale(currency),
  }).format(amount as Intl.StringNumericLiteral)
}

export function formatDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(
    new Date(year, month - 1, day),
  )
}

export const writeErrors: Record<string, string> = {
  forbidden: 'You don’t have permission to make this change.',
}
