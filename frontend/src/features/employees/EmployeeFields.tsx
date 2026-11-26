import { Box, InputAdornment } from '@mui/material'
import type {
  FieldValues,
  Path,
  UseFormRegister,
  UseFormRegisterReturn,
} from 'react-hook-form'
import LabeledField from '../authentication/LabeledField'
import {
  employmentStatuses,
  employmentStatusLabels,
  employmentTypes,
  employmentTypeLabels,
} from './api'
import type { EmployeeOptions, GeneralValues } from './form'

type GeneralName = keyof GeneralValues

export function GeneralFields({
  prefix,
  register,
  errors,
  options,
}: {
  prefix: string
  register: (name: GeneralName) => UseFormRegisterReturn
  errors: Partial<Record<GeneralName, { message?: string }>>
  options: EmployeeOptions
}) {
  const field = (name: GeneralName) => ({
    id: `${prefix}-${name.replaceAll('_', '-')}`,
    field: register(name),
    errorMessage: errors[name]?.message,
  })
  const native = { select: { native: true } }

  return (
    <>
      <LabeledField
        label="First name"
        autoComplete="off"
        {...field('first_name')}
      />
      <LabeledField
        label="Last name"
        autoComplete="off"
        {...field('last_name')}
      />
      <LabeledField
        label="Work email"
        type="email"
        autoComplete="off"
        helperText="Optional."
        {...field('work_email')}
      />
      <LabeledField
        label="Country"
        select
        slotProps={native}
        {...field('country_code')}
      >
        <option value="">Choose a country</option>
        {options.countries.data?.countries.map((country) => (
          <option key={country.code} value={country.code}>
            {country.name}
          </option>
        ))}
      </LabeledField>
      <LabeledField
        label="Job title"
        select
        slotProps={native}
        {...field('job_title_id')}
      >
        <option value="">Choose a job title</option>
        {options.jobTitles.data?.map((title) => (
          <option key={title.id} value={title.id}>
            {title.name}
          </option>
        ))}
      </LabeledField>
      <LabeledField
        label="Department"
        select
        slotProps={native}
        {...field('department_id')}
      >
        <option value="">No department</option>
        {options.departments.data?.map((department) => (
          <option key={department.id} value={department.id}>
            {department.name}
          </option>
        ))}
      </LabeledField>
      <LabeledField
        label="Employment type"
        select
        slotProps={native}
        {...field('employment_type')}
      >
        {employmentTypes.map((type) => (
          <option key={type} value={type}>
            {employmentTypeLabels[type]}
          </option>
        ))}
      </LabeledField>
      <LabeledField
        label="Employment status"
        select
        slotProps={native}
        {...field('employment_status')}
      >
        {employmentStatuses.map((status) => (
          <option key={status} value={status}>
            {employmentStatusLabels[status]}
          </option>
        ))}
      </LabeledField>
      <LabeledField
        label="Hire date"
        type="date"
        helperText="Optional."
        slotProps={{ inputLabel: { shrink: true } }}
        {...field('hire_date')}
      />
    </>
  )
}

export function SalaryField<T extends FieldValues>({
  id,
  name,
  register,
  errorMessage,
  currency,
  autoFocus,
}: {
  id: string
  name: Path<T>
  register: UseFormRegister<T>
  errorMessage?: string
  currency: string | null | undefined
  autoFocus?: boolean
}) {
  return (
    <Box sx={{ maxWidth: 360 }}>
      <LabeledField
        id={id}
        label="Annual gross base salary"
        field={register(name)}
        errorMessage={errorMessage}
        helperText={
          currency
            ? `Annual amount in ${currency}, the organization’s reporting currency.`
            : 'Annual amount in the organization’s reporting currency.'
        }
        autoComplete="off"
        autoFocus={autoFocus}
        slotProps={{
          htmlInput: {
            inputMode: currency === 'JPY' ? 'numeric' : 'decimal',
            maxLength: 16,
            sx: { fontVariantNumeric: 'tabular-nums' },
          },
          input: currency
            ? {
                startAdornment: (
                  <InputAdornment position="start" aria-hidden>
                    {currency}
                  </InputAdornment>
                ),
              }
            : undefined,
        }}
      />
    </Box>
  )
}
