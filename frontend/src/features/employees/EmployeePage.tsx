import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import DetailsPanel from '../../app/DetailsPanel'
import { zodResolver } from '../../app/forms'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import {
  employeeKey,
  employeesKey,
  employmentStatusLabels,
  employmentTypeLabels,
  formatDate,
  formatMoney,
  getEmployee,
  updateCompensation,
  updateEmployee,
  type Employee,
} from './api'
import DeleteEmployeeDialog from './DeleteEmployeeDialog'
import { GeneralFields, SalaryField } from './EmployeeFields'
import EmployeeStatusChip from './EmployeeStatusChip'
import {
  applyServerErrors,
  fieldGrid,
  generalPayload,
  generalSchema,
  generalValues,
  salarySchema,
  useEmployeeOptions,
  type GeneralValues,
} from './form'

const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' })
const generalNames = Object.keys(generalSchema.shape) as (keyof GeneralValues)[]

function useEmployeeWrite() {
  const client = useQueryClient()
  return {
    saved(updated: Employee) {
      client.setQueryData(employeeKey(String(updated.id)), updated)
      void client.invalidateQueries({
        queryKey: employeesKey,
        predicate: (query) => query.queryKey[1] !== 'detail',
      })
    },
    // Refresh grants after a denial without replaying the write.
    failed(cause: unknown) {
      if (cause instanceof ApiError && cause.permissionDenied)
        void client.invalidateQueries({ queryKey: ['session'] })
    },
  }
}

function EditDetailsForm({
  employee,
  onCancel,
  onSaved,
}: {
  employee: Employee
  onCancel: () => void
  onSaved: () => void
}) {
  const options = useEmployeeOptions()
  const write = useEmployeeWrite()
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<GeneralValues>({
    resolver: zodResolver(generalSchema),
    defaultValues: generalValues(employee),
  })

  const failed =
    options.countries.error ??
    options.jobTitles.error ??
    options.departments.error
  if (failed)
    return (
      <RequestError
        error={failed}
        onRetry={() => {
          void options.countries.refetch()
          void options.jobTitles.refetch()
          void options.departments.refetch()
        }}
        resource="form"
      />
    )
  if (
    !options.countries.data ||
    !options.jobTitles.data ||
    !options.departments.data
  )
    return <Typography role="status">Loading form…</Typography>

  async function submit(values: GeneralValues) {
    setError('')
    try {
      write.saved(await updateEmployee(employee.id, generalPayload(values)))
      onSaved()
    } catch (cause) {
      setError(applyServerErrors(cause, generalNames, setFieldError))
      write.failed(cause)
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 5, sm: 7 } }}>
      <Box
        component="form"
        noValidate
        aria-labelledby="edit-details-title"
        aria-busy={isSubmitting}
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <Stack spacing={6}>
          <Typography id="edit-details-title" component="h2" variant="h6">
            Edit details
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
          <Box sx={fieldGrid}>
            <GeneralFields
              prefix="edit-employee"
              register={register}
              errors={errors}
              options={options}
            />
          </Box>
          <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap' }}>
            <Button variant="contained" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save changes'}
            </Button>
            <Button disabled={isSubmitting} onClick={onCancel}>
              Cancel
            </Button>
          </Stack>
        </Stack>
      </Box>
    </Paper>
  )
}

function CompensationDialog({
  employee,
  onClose,
  onSaved,
}: {
  employee: Employee
  onClose: () => void
  onSaved: () => void
}) {
  const write = useEmployeeWrite()
  const [error, setError] = useState('')
  const schema = z.object({
    annual_gross_base_salary: salarySchema(employee.currency),
  })
  type Fields = z.infer<typeof schema>
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: {
      annual_gross_base_salary: employee.annual_gross_base_salary ?? '',
    },
  })

  async function submit({ annual_gross_base_salary }: Fields) {
    setError('')
    try {
      write.saved(
        await updateCompensation(employee.id, annual_gross_base_salary),
      )
      onSaved()
    } catch (cause) {
      setError(
        applyServerErrors(cause, ['annual_gross_base_salary'], setFieldError),
      )
      write.failed(cause)
    }
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
      aria-labelledby="compensation-title"
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id="compensation-title">Update salary</DialogTitle>
      <Box
        component="form"
        noValidate
        aria-busy={isSubmitting}
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <DialogContent>
          <Stack spacing={5}>
            {error && <Alert severity="error">{error}</Alert>}
            <SalaryField
              id="compensation-salary"
              name="annual_gross_base_salary"
              register={register}
              errorMessage={errors.annual_gross_base_salary?.message}
              currency={employee.currency}
              autoFocus
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 5, pb: 5, flexWrap: 'wrap', gap: 2 }}>
          <Button disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save salary'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}

export default function EmployeePage({ user }: { user: AuthenticatedUser }) {
  const id = useParams().id ?? ''
  const navigate = useNavigate()
  const location = useLocation()
  const arrival = location.state as { notice?: string; edit?: boolean } | null
  const canEdit = hasPermission(user, 'employees.update_general')
  const canDelete = hasPermission(user, 'employees.delete')
  const canReadSalary = hasPermission(user, 'compensation.read')
  const canUpdateSalary =
    canReadSalary && hasPermission(user, 'compensation.update')
  const query = useQuery({
    queryKey: employeeKey(id),
    queryFn: ({ signal }) => getEmployee(id, signal),
    retry: false,
  })
  const employee = query.data
  const [editing, setEditing] = useState(Boolean(arrival?.edit) && canEdit)
  const [notice, setNotice] = useState(arrival?.notice ?? '')
  const [compensating, setCompensating] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const back = (
    <Link
      component={RouterLink}
      to="/employees"
      sx={{ alignSelf: 'flex-start', fontWeight: 650 }}
    >
      Back to employees
    </Link>
  )

  if (query.isPending)
    return (
      <Stack spacing={5}>
        {back}
        <Typography role="status">Loading employee…</Typography>
      </Stack>
    )
  if (query.isError || !employee)
    return (
      <Stack spacing={5}>
        {back}
        <RequestError
          error={query.error ?? new Error('Missing employee')}
          onRetry={() => void query.refetch()}
          loading={query.isFetching}
          resource="employee"
        />
      </Stack>
    )

  const salary =
    canReadSalary && employee.annual_gross_base_salary && employee.currency
      ? formatMoney(employee.annual_gross_base_salary, employee.currency)
      : undefined

  return (
    <Stack spacing={6} sx={{ maxWidth: 1040 }}>
      {back}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={4}
        sx={{
          alignItems: { xs: 'flex-start', md: 'center' },
          justifyContent: 'space-between',
        }}
      >
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Typography
            component="h1"
            variant="h1"
            sx={{ overflowWrap: 'anywhere' }}
          >
            {employee.full_name}
          </Typography>
          <Stack
            direction="row"
            spacing={3}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <EmployeeStatusChip status={employee.employment_status} />
            <Typography color="text.secondary">
              {employee.job_title.name}
              {employee.department && ` · ${employee.department.name}`}
            </Typography>
          </Stack>
        </Stack>
        <Stack direction="row" spacing={3} sx={{ flexShrink: 0 }}>
          {canEdit && !editing && (
            <Button
              variant="outlined"
              onClick={() => {
                setNotice('')
                setEditing(true)
              }}
            >
              Edit details
            </Button>
          )}
          {canDelete && (
            <Button
              variant="outlined"
              color="error"
              onClick={() => {
                setNotice('')
                setDeleting(true)
              }}
            >
              Delete employee
            </Button>
          )}
        </Stack>
      </Stack>
      {notice && (
        <Alert severity="success" role="status">
          {notice}
        </Alert>
      )}
      {editing ? (
        <EditDetailsForm
          employee={employee}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            setNotice('Employee details saved.')
          }}
        />
      ) : (
        <DetailsPanel
          title="Employment details"
          rows={[
            ['Employee code', employee.employee_code],
            ['Work email', employee.work_email ?? 'Not provided'],
            ['Job title', employee.job_title.name],
            ['Department', employee.department?.name ?? 'None'],
            ['Country', employee.country_name],
            ['Employment type', employmentTypeLabels[employee.employment_type]],
            [
              'Employment status',
              employmentStatusLabels[employee.employment_status],
            ],
            [
              'Hire date',
              employee.hire_date
                ? formatDate(employee.hire_date)
                : 'Not provided',
            ],
            ['Added', timestamp.format(new Date(employee.created_at))],
          ]}
        />
      )}
      {canReadSalary && (
        <Paper
          component="section"
          variant="outlined"
          aria-labelledby="compensation-heading"
          sx={{ p: { xs: 5, sm: 7 } }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={4}
            sx={{
              alignItems: { xs: 'flex-start', sm: 'flex-end' },
              justifyContent: 'space-between',
            }}
          >
            <Stack spacing={2}>
              <Typography id="compensation-heading" component="h2" variant="h6">
                Compensation
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Annual gross base salary
                {employee.currency && ` (${employee.currency})`}
              </Typography>
              <Typography
                sx={{
                  fontSize: '1.5rem',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {salary ?? 'Not recorded'}
              </Typography>
            </Stack>
            {canUpdateSalary && (
              <Button
                variant="outlined"
                onClick={() => {
                  setNotice('')
                  setCompensating(true)
                }}
              >
                Update salary
              </Button>
            )}
          </Stack>
        </Paper>
      )}
      {compensating && (
        <CompensationDialog
          employee={employee}
          onClose={() => setCompensating(false)}
          onSaved={() => {
            setCompensating(false)
            setNotice('Salary updated.')
          }}
        />
      )}
      {deleting && (
        <DeleteEmployeeDialog
          employee={employee}
          onClose={() => setDeleting(false)}
          onDeleted={(message) =>
            navigate('/employees', { state: { notice: message } })
          }
        />
      )}
    </Stack>
  )
}
