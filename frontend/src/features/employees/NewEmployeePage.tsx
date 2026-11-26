import {
  Alert,
  Box,
  Button,
  Divider,
  Link,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { zodResolver } from '../../app/forms'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import LabeledField from '../authentication/LabeledField'
import { hasPermission } from '../authentication/permissions'
import {
  createEmployee,
  employeeKey,
  employeesKey,
  reportingCurrency,
} from './api'
import { GeneralFields, SalaryField } from './EmployeeFields'
import {
  applyServerErrors,
  emptyGeneral,
  fieldGrid,
  generalPayload,
  generalSchema,
  salarySchema,
  useEmployeeOptions,
  type EmployeeOptions,
} from './form'

function createSchema(currency: string | null) {
  return generalSchema.extend({
    employee_code: z
      .string()
      .trim()
      .min(1, 'Enter an employee code.')
      .max(32, 'Use 32 characters or fewer.')
      .regex(/^[A-Za-z0-9-]+$/, 'Use letters, numbers and hyphens only.'),
    annual_gross_base_salary: salarySchema(currency),
  })
}

type Fields = z.infer<ReturnType<typeof createSchema>>
const fieldNames = [
  'employee_code',
  ...Object.keys(generalSchema.shape),
  'annual_gross_base_salary',
] as (keyof Fields)[]

function CreateForm({
  currency,
  options,
}: {
  currency: string | null
  options: EmployeeOptions
}) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(createSchema(currency)),
    defaultValues: {
      employee_code: '',
      ...emptyGeneral,
      annual_gross_base_salary: '',
    },
  })

  async function submit(values: Fields) {
    setError('')
    try {
      const employee = await createEmployee({
        employee_code: values.employee_code.toUpperCase(),
        ...generalPayload(values),
        annual_gross_base_salary: values.annual_gross_base_salary,
      })
      client.setQueryData(employeeKey(String(employee.id)), employee)
      void client.invalidateQueries({
        queryKey: employeesKey,
        predicate: (query) => query.queryKey[1] !== 'detail',
      })
      void client.invalidateQueries({ queryKey: ['classifications'] })
      navigate(`/employees/${employee.id}`, {
        state: { notice: 'Employee added.' },
      })
    } catch (cause) {
      setError(applyServerErrors(cause, fieldNames, setFieldError))
      if (cause instanceof ApiError && cause.permissionDenied)
        void client.invalidateQueries({ queryKey: ['session'] })
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 5, sm: 7 } }}>
      <Box
        component="form"
        noValidate
        aria-label="New employee"
        aria-busy={isSubmitting}
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <Stack spacing={6}>
          {error && <Alert severity="error">{error}</Alert>}
          <Box sx={fieldGrid}>
            <LabeledField
              id="new-employee-code"
              label="Employee code"
              field={register('employee_code')}
              errorMessage={errors.employee_code?.message}
              helperText="Letters, numbers and hyphens. It can’t be changed later."
              autoComplete="off"
              slotProps={{ htmlInput: { maxLength: 32 } }}
            />
            <GeneralFields
              prefix="new-employee"
              register={register}
              errors={errors}
              options={options}
            />
          </Box>
          <Divider />
          <Stack spacing={4}>
            <Typography component="h2" variant="h6">
              Compensation
            </Typography>
            <SalaryField
              id="new-employee-salary"
              name="annual_gross_base_salary"
              register={register}
              errorMessage={errors.annual_gross_base_salary?.message}
              currency={currency}
            />
          </Stack>
          <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap' }}>
            <Button variant="contained" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating…' : 'Create employee'}
            </Button>
            <Button
              component={RouterLink}
              to="/employees"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
          </Stack>
        </Stack>
      </Box>
    </Paper>
  )
}

export default function NewEmployeePage({ user }: { user: AuthenticatedUser }) {
  const canReadOrganization = hasPermission(user, 'organization.read')
  const options = useEmployeeOptions()
  const currency = useQuery({
    queryKey: [...employeesKey, 'currency', { canReadOrganization }],
    queryFn: ({ signal }) => reportingCurrency(canReadOrganization, signal),
    retry: false,
  })
  const failed =
    options.countries.error ??
    options.jobTitles.error ??
    options.departments.error
  const loading =
    currency.isPending ||
    options.countries.isPending ||
    options.jobTitles.isPending ||
    options.departments.isPending

  return (
    <Stack spacing={6} sx={{ maxWidth: 960 }}>
      <Link
        component={RouterLink}
        to="/employees"
        sx={{ alignSelf: 'flex-start', fontWeight: 650 }}
      >
        Back to employees
      </Link>
      <Stack spacing={3}>
        <Typography variant="h1" component="h1">
          Add employee
        </Typography>
        <Typography color="text.secondary">
          Every employee needs a job title and an annual gross base salary.
        </Typography>
      </Stack>
      {failed ? (
        <RequestError
          error={failed}
          onRetry={() => {
            void options.countries.refetch()
            void options.jobTitles.refetch()
            void options.departments.refetch()
          }}
          resource="form"
        />
      ) : loading ? (
        <Typography role="status">Loading form…</Typography>
      ) : options.jobTitles.data?.length === 0 ? (
        <Alert severity="info">
          Add a job title before adding employees.{' '}
          {hasPermission(user, 'classifications.manage') && (
            <Link component={RouterLink} to="/classifications">
              Manage classifications
            </Link>
          )}
        </Alert>
      ) : (
        <CreateForm currency={currency.data ?? null} options={options} />
      )}
    </Stack>
  )
}
