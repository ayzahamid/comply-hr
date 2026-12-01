import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError, mutate, readData, request } from '../../app/api'
import { zodResolver } from '../../app/forms'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import LabeledField from '../authentication/LabeledField'
import { hasPermission } from '../authentication/permissions'
import {
  registrationOptions,
  type RegistrationOptions,
} from '../onboarding/api'
import { statusLabels, type OrganizationRow } from '../platform/api'
import { LoadingState } from '../../app/Loading'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter your organization name.').max(150),
  industry: z.string().trim().min(1, 'Enter your industry.').max(100),
  country_code: z.string().min(2, 'Select a country.'),
  reporting_currency: z.string().min(3, 'Select a reporting currency.'),
})

type Fields = z.infer<typeof schema>
const fieldNames = Object.keys(schema.shape) as (keyof Fields)[]
const settingsKey = ['organization-settings'] as const

async function getSettings(signal: AbortSignal) {
  return readData<OrganizationRow>(await request('/organization', { signal }))
}

async function updateSettings(fields: Fields) {
  return readData<OrganizationRow>(
    await mutate('/organization', 'PATCH', fields),
  )
}

function SettingsForm({
  organization,
  options,
  editable,
}: {
  organization: OrganizationRow
  options: RegistrationOptions
  editable: boolean
}) {
  const client = useQueryClient()
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: organization.name,
      industry: organization.industry,
      country_code: organization.country_code,
      reporting_currency: organization.reporting_currency,
    },
  })

  async function submit(fields: Fields) {
    setError('')
    setSaved(false)
    try {
      const updated = await updateSettings(fields)
      client.setQueryData(settingsKey, updated)
      reset(fields)
      setSaved(true)
      // The shell shows the organization name from the session.
      void client.invalidateQueries({ queryKey: ['session'] })
    } catch (cause) {
      if (cause instanceof ApiError && cause.fields) {
        for (const field of fieldNames) {
          const message = cause.fields[field]?.[0]
          if (message)
            setFieldError(
              field,
              { type: 'server', message },
              { shouldFocus: true },
            )
        }
        setError('Check the highlighted fields.')
      } else {
        setError(
          cause instanceof ApiError && cause.permissionDenied
            ? 'You don’t have permission to change these settings.'
            : 'Couldn’t save the settings. Try again.',
        )
      }
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 5, sm: 7 } }}>
      <Box
        component="form"
        noValidate
        aria-busy={isSubmitting}
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <Stack spacing={6}>
          {saved && (
            <Alert severity="success" role="status">
              Settings saved.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <Box
            sx={{
              display: 'grid',
              gap: 5,
              gridTemplateColumns: {
                xs: 'minmax(0, 1fr)',
                sm: 'repeat(2, minmax(0, 1fr))',
              },
            }}
          >
            <LabeledField
              id="settings-name"
              label="Organization name"
              field={register('name')}
              errorMessage={errors.name?.message}
              disabled={!editable}
            />
            <LabeledField
              id="settings-industry"
              label="Industry"
              field={register('industry')}
              errorMessage={errors.industry?.message}
              disabled={!editable}
            />
            <LabeledField
              id="settings-country"
              label="Country"
              select
              field={register('country_code')}
              errorMessage={errors.country_code?.message}
              disabled={!editable}
              slotProps={{ select: { native: true } }}
            >
              {options.countries.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name}
                </option>
              ))}
            </LabeledField>
            <LabeledField
              id="settings-currency"
              label="Reporting currency"
              select
              field={register('reporting_currency')}
              errorMessage={errors.reporting_currency?.message}
              helperText="Salaries are recorded in this currency."
              disabled={!editable}
              slotProps={{ select: { native: true } }}
            >
              {options.currencies.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </LabeledField>
          </Box>
          {editable && (
            <Box>
              <Button variant="contained" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving…' : 'Save changes'}
              </Button>
            </Box>
          )}
        </Stack>
      </Box>
    </Paper>
  )
}

export default function SettingsPage({ user }: { user: AuthenticatedUser }) {
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: ({ signal }) => getSettings(signal),
    retry: false,
  })
  const options = useQuery({
    queryKey: ['registration-options'],
    queryFn: ({ signal }) => registrationOptions(signal),
    retry: false,
  })
  const failed = settings.error ?? options.error

  return (
    <Stack spacing={7} sx={{ maxWidth: 960 }}>
      <Stack spacing={3}>
        <Typography variant="h1" component="h1">
          Organization settings
        </Typography>
        <Typography color="text.secondary">
          These details identify your organization across ComplyHR.
        </Typography>
      </Stack>
      {failed ? (
        <RequestError
          error={failed}
          onRetry={() => {
            void settings.refetch()
            void options.refetch()
          }}
        />
      ) : !settings.data || !options.data ? (
        <LoadingState label="Loading settings…" />
      ) : (
        <>
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">
              Organization status
            </Typography>
            <Typography sx={{ fontWeight: 650 }}>
              {statusLabels[settings.data.status]}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              ComplyHR manages your organization’s status.
            </Typography>
          </Stack>
          <SettingsForm
            organization={settings.data}
            options={options.data}
            editable={hasPermission(user, 'organization.update')}
          />
        </>
      )}
    </Stack>
  )
}
