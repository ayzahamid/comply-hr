import {
  Alert,
  Box,
  Button,
  Link,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { Link as RouterLink } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { workEmail, zodResolver } from '../../app/forms'
import AuthFrame from '../authentication/AuthFrame'
import LabeledField from '../authentication/LabeledField'
import {
  registerOrganization,
  registrationOptions,
  type RegistrationOptions,
} from './api'
import OnboardingNotice from './OnboardingNotice'
import { passwordFields, passwordsMatch } from './passwordFields'
import { LoadingState } from '../../app/Loading'

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter your organization name.').max(150),
    industry: z.string().trim().min(1, 'Enter your industry.').max(100),
    country_code: z.string().min(2, 'Select a country.'),
    reporting_currency: z.string().min(3, 'Select a reporting currency.'),
    first_name: z.string().trim().min(1, 'Enter your first name.').max(100),
    last_name: z.string().trim().min(1, 'Enter your last name.').max(100),
    email_address: workEmail,
    ...passwordFields,
  })
  .refine(
    ({ password, password_confirmation }) => password === password_confirmation,
    passwordsMatch,
  )

type Fields = z.infer<typeof schema>

function FormSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <Typography component="legend" variant="h6" sx={{ p: 0, mb: 5 }}>
        {title}
      </Typography>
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
        {children}
      </Box>
    </Box>
  )
}

function RegistrationForm({
  options,
  onComplete,
}: {
  options: RegistrationOptions
  onComplete: () => void
}) {
  const defaultValues: Fields = {
    name: '',
    industry: '',
    country_code: '',
    reporting_currency: options.default_currency,
    first_name: '',
    last_name: '',
    email_address: '',
    password: '',
    password_confirmation: '',
  }
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    defaultValues,
    resolver: zodResolver(schema),
  })
  const [error, setSubmitError] = useState('')

  async function submit({
    name,
    industry,
    country_code,
    reporting_currency,
    ...administrator
  }: Fields) {
    setSubmitError('')
    try {
      await registerOrganization({
        organization: { name, industry, country_code, reporting_currency },
        administrator,
      })
      onComplete()
    } catch (cause) {
      const fields = cause instanceof ApiError ? cause.fields : undefined
      let focus = true
      for (const [key, messages] of Object.entries(fields ?? {})) {
        if (!Object.hasOwn(defaultValues, key) || !messages[0]) continue
        setError(
          key as keyof Fields,
          { type: 'server', message: messages[0] },
          { shouldFocus: focus },
        )
        focus = false
      }
      setSubmitError(
        cause instanceof ApiError && cause.status === 429
          ? 'Too many registration attempts. Try again in a few minutes.'
          : focus
            ? 'Couldn’t submit the registration. Try again.'
            : 'Check the highlighted fields.',
      )
    }
  }

  const field = (key: keyof Fields) => ({
    id: 'registration-' + key,
    field: register(key),
    errorMessage: errors[key]?.message,
  })

  return (
    <Paper
      component="form"
      variant="outlined"
      noValidate
      aria-busy={isSubmitting}
      onSubmit={(event) => void handleSubmit(submit)(event)}
      sx={{ p: { xs: 5, sm: 8 }, overflow: 'hidden' }}
    >
      <Stack spacing={7}>
        {error && <Alert severity="error">{error}</Alert>}
        <FormSection title="Organization details">
          <LabeledField
            {...field('name')}
            label="Organization name"
            autoComplete="organization"
          />
          <LabeledField {...field('industry')} label="Industry" />
          <LabeledField
            {...field('country_code')}
            label="Country"
            select
            slotProps={{ select: { native: true } }}
          >
            <option value="">Select a country</option>
            {options.countries.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </LabeledField>
          <LabeledField
            {...field('reporting_currency')}
            label="Reporting currency"
            select
            slotProps={{ select: { native: true } }}
          >
            {options.currencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </LabeledField>
        </FormSection>
        <Box sx={{ borderTop: 1, borderColor: 'divider', pt: 7 }}>
          <FormSection title="Administrator account">
            <LabeledField
              {...field('first_name')}
              label="First name"
              autoComplete="given-name"
            />
            <LabeledField
              {...field('last_name')}
              label="Last name"
              autoComplete="family-name"
            />
            <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
              <LabeledField
                {...field('email_address')}
                label="Work email"
                type="email"
                autoComplete="email"
              />
            </Box>
            <LabeledField
              {...field('password')}
              label="Password"
              type="password"
              autoComplete="new-password"
              helperText="Use at least 12 characters."
            />
            <LabeledField
              {...field('password_confirmation')}
              label="Confirm password"
              type="password"
              autoComplete="new-password"
            />
          </FormSection>
        </Box>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={4}
          sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
        >
          <Typography variant="body2" color="text.secondary">
            Already registered?{' '}
            <Link component={RouterLink} to="/login">
              Sign in
            </Link>
          </Typography>
          <Button type="submit" variant="contained" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting…' : 'Register organization'}
          </Button>
        </Stack>
      </Stack>
    </Paper>
  )
}

export default function RegisterPage() {
  const [complete, setComplete] = useState(false)
  const options = useQuery({
    queryKey: ['registration-options'],
    queryFn: ({ signal }) => registrationOptions(signal),
    retry: false,
  })

  if (complete)
    return (
      <OnboardingNotice
        title="Check your inbox"
        description="If your registration can be processed, you’ll receive a link to verify your work email. After verification, your organization will be reviewed."
      >
        <Button component={RouterLink} to="/login" variant="outlined">
          Return to sign in
        </Button>
      </OnboardingNotice>
    )

  return (
    <AuthFrame workspace>
      <Stack spacing={7}>
        <Stack spacing={3}>
          <Typography component="h1" variant="h1">
            Register your organization
          </Typography>
          <Typography color="text.secondary">
            Create your organization and its first administrator account.
          </Typography>
        </Stack>
        {options.isPending && (
          <LoadingState label="Loading country and currency options…" />
        )}
        {options.isError && (
          <Stack spacing={3} sx={{ alignItems: 'flex-start' }}>
            <Alert severity="error">
              Couldn’t load country and currency options.
            </Alert>
            <Button
              onClick={() => void options.refetch()}
              disabled={options.isFetching}
              variant="outlined"
            >
              Try again
            </Button>
          </Stack>
        )}
        {options.data && (
          <RegistrationForm
            options={options.data}
            onComplete={() => setComplete(true)}
          />
        )}
      </Stack>
    </AuthFrame>
  )
}
