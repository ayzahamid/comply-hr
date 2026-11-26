import { readData, request } from '../../app/api'
import type { Money } from '../compensation/api'

export type WorkforceOverview = {
  total_employees: number
  active_employees: number
  countries: number
  departments: number
  by_country: {
    country_code: string
    country_name: string
    employee_count: number
  }[]
  by_department: {
    department: { id: number; name: string } | null
    employee_count: number
  }[]
  /** Present only with `employees.read`. */
  recent_employees?: {
    id: number
    full_name: string
    job_title: { id: number; name: string }
    country_name: string
    created_at: string
  }[]
  /** Present only with `analytics.compensation.read`. */
  compensation?: {
    currency: string
    total: Money | null
    average: Money | null
  }
}

export const workforceKey = ['analytics', 'workforce'] as const

export async function getWorkforce(signal: AbortSignal) {
  return readData<WorkforceOverview>(
    await request('/dashboard/workforce', { signal }),
  )
}
