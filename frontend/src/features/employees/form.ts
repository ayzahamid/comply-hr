import { useQuery } from '@tanstack/react-query'
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import {
  classificationKey,
  listClassifications,
  serverFieldMessage,
} from '../classifications/api'
import { registrationOptions } from '../onboarding/api'
import {
  currencyScale,
  type Employee,
  type EmploymentStatus,
  type EmploymentType,
  type GeneralFields,
} from './api'

const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter a ${label}.`)
    .max(100, 'Use 100 characters or fewer.')

export const generalSchema = z.object({
  first_name: name('first name'),
  last_name: name('last name'),
  work_email: z
    .string()
    .trim()
    .max(254, 'Use an email address with 254 characters or fewer.')
    .refine(
      (value) => value === '' || z.email().safeParse(value).success,
      'Enter a valid email address.',
    ),
  country_code: z.string().min(1, 'Choose a country.'),
  job_title_id: z.string().min(1, 'Choose a job title.'),
  department_id: z.string(),
  employment_type: z.string().min(1, 'Choose an employment type.'),
  employment_status: z.string().min(1, 'Choose an employment status.'),
  hire_date: z.string(),
})

export type GeneralValues = z.infer<typeof generalSchema>

export const fieldGrid = {
  display: 'grid',
  gap: 5,
  gridTemplateColumns: {
    xs: 'minmax(0, 1fr)',
    sm: 'repeat(2, minmax(0, 1fr))',
  },
} as const

export function salarySchema(currency: string | null | undefined) {
  const scale = currencyScale(currency)
  return z
    .string()
    .trim()
    .min(1, 'Enter the annual gross base salary.')
    .regex(/^\d+(\.\d+)?$/, 'Enter digits only, for example 85000.')
    .refine(
      (value) => (value.split('.')[1] ?? '').length <= scale,
      scale === 0
        ? 'Enter a whole amount.'
        : `Enter an amount with up to ${scale} decimal places.`,
    )
    .refine(
      (value) => value.split('.')[0].replace(/^0+(?=\d)/, '').length <= 12,
      'Enter an amount below one trillion.',
    )
}

export const emptyGeneral: GeneralValues = {
  first_name: '',
  last_name: '',
  work_email: '',
  country_code: '',
  job_title_id: '',
  department_id: '',
  employment_type: 'full_time',
  employment_status: 'active',
  hire_date: '',
}

export function generalValues(employee: Employee): GeneralValues {
  return {
    first_name: employee.first_name,
    last_name: employee.last_name,
    work_email: employee.work_email ?? '',
    country_code: employee.country_code,
    job_title_id: String(employee.job_title.id),
    department_id: employee.department ? String(employee.department.id) : '',
    employment_type: employee.employment_type,
    employment_status: employee.employment_status,
    hire_date: employee.hire_date ?? '',
  }
}

export function generalPayload(values: GeneralValues): GeneralFields {
  return {
    first_name: values.first_name,
    last_name: values.last_name,
    work_email: values.work_email || null,
    country_code: values.country_code,
    job_title_id: Number(values.job_title_id),
    department_id: values.department_id ? Number(values.department_id) : null,
    employment_type: values.employment_type as EmploymentType,
    employment_status: values.employment_status as EmploymentStatus,
    hire_date: values.hire_date || null,
  }
}

export const fieldLabels: Record<string, string> = {
  employee_code: 'Employee code',
  first_name: 'First name',
  last_name: 'Last name',
  work_email: 'Work email',
  country_code: 'Country',
  job_title_id: 'Job title',
  department_id: 'Department',
  employment_type: 'Employment type',
  employment_status: 'Employment status',
  hire_date: 'Hire date',
  annual_gross_base_salary: 'Annual gross base salary',
}

// Maps an API failure onto form fields and returns the form-level alert.
export function applyServerErrors<T extends FieldValues>(
  cause: unknown,
  fields: Path<T>[],
  setError: UseFormSetError<T>,
) {
  if (!(cause instanceof ApiError))
    return 'Couldn’t save the changes. Try again.'
  if (cause.permissionDenied)
    return 'You don’t have permission to make this change.'
  let mapped = false
  for (const field of fields) {
    const messages =
      cause.fields?.[field] ?? cause.fields?.[field.replace(/_id$/, '')]
    if (!messages?.[0]) continue
    setError(
      field,
      {
        type: 'server',
        message: serverFieldMessage(fieldLabels[field] ?? field, messages[0]),
      },
      { shouldFocus: !mapped },
    )
    mapped = true
  }
  if (mapped) return 'Check the highlighted fields.'
  if (cause.status === 422) return 'Check the submitted values.'
  if (cause.status === 404) return 'This employee no longer exists.'
  if (cause.status === 401) return 'Your session has expired.'
  return 'Couldn’t save the changes. Try again.'
}

// Country options are public; classification lists need classifications.read.
export function useEmployeeOptions(classifications = true) {
  const countries = useQuery({
    queryKey: ['registration-options'],
    queryFn: ({ signal }) => registrationOptions(signal),
    retry: false,
  })
  const jobTitles = useQuery({
    queryKey: classificationKey('job_titles'),
    queryFn: ({ signal }) => listClassifications('job_titles', signal),
    enabled: classifications,
    retry: false,
  })
  const departments = useQuery({
    queryKey: classificationKey('departments'),
    queryFn: ({ signal }) => listClassifications('departments', signal),
    enabled: classifications,
    retry: false,
  })
  return { countries, jobTitles, departments }
}

export type EmployeeOptions = ReturnType<typeof useEmployeeOptions>
