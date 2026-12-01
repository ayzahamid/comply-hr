import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { zodResolver } from '../../app/forms'
import LabeledField from '../authentication/LabeledField'
import { acceptInvitation, previewInvitation } from './api'
import OnboardingNotice from './OnboardingNotice'
import { passwordFields, passwordsMatch } from './passwordFields'
import { useLinkToken } from './useLinkToken'
import { LoadingState } from '../../app/Loading'

const schema = z
  .object({
    first_name: z.string().trim().min(1, 'Enter your first name.').max(100),
    last_name: z.string().trim().min(1, 'Enter your last name.').max(100),
    ...passwordFields,
  })
  .refine(
    ({ password, password_confirmation }) => password === password_confirmation,
    passwordsMatch,
  )

type Fields = z.infer<typeof schema>
const fieldNames = [
  'first_name',
  'last_name',
  'password',
  'password_confirmation',
] as const

function InvalidInvitation() {
  return (
    <OnboardingNotice title="Invitation unavailable">
      <Alert severity="error">
        This invitation link is invalid or has expired.
      </Alert>
      <Typography color="text.secondary">
        Ask your organization administrator to send a new invitation. If you
        already accepted it, sign in with your password.
      </Typography>
      <Button component={Link} to="/login" variant="contained">
        Go to sign in
      </Button>
    </OnboardingNotice>
  )
}

export default function AcceptInvitationPage({
  onAccepted,
}: {
  onAccepted: () => Promise<void>
}) {
  const token = useLinkToken()
  const navigate = useNavigate()
  const [consumed, setConsumed] = useState(false)
  const [error, setError] = useState('')
  // The token stays in component memory. The cache key never includes it.
  const preview = useQuery({
    queryKey: ['invitation-preview'],
    queryFn: () => previewInvitation(token!),
    enabled: Boolean(token),
    retry: false,
    gcTime: 0,
  })
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: {
      first_name: '',
      last_name: '',
      password: '',
      password_confirmation: '',
    },
  })

  const invalid =
    !token ||
    consumed ||
    (preview.error instanceof ApiError &&
      preview.error.code === 'token_invalid')
  if (invalid) return <InvalidInvitation />

  if (preview.isPending)
    return (
      <OnboardingNotice title="Join ComplyHR">
        <LoadingState label="Checking your invitation…" />
      </OnboardingNotice>
    )

  if (preview.isError)
    return (
      <OnboardingNotice title="Join ComplyHR">
        <Alert severity="error">Couldn’t check your invitation.</Alert>
        <Button
          variant="outlined"
          onClick={() => void preview.refetch()}
          disabled={preview.isFetching}
        >
          Try again
        </Button>
      </OnboardingNotice>
    )

  const invitation = preview.data

  async function submit(details: Fields) {
    setError('')
    try {
      await acceptInvitation(token!, details)
      await onAccepted()
      await navigate('/login', {
        replace: true,
        state: { invitationAccepted: true },
      })
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'token_invalid') {
        setConsumed(true)
      } else if (cause instanceof ApiError && cause.fields) {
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
        setError('Couldn’t create your account. Try again.')
      }
    }
  }

  return (
    <OnboardingNotice
      title={`Join ${invitation.organization.name}`}
      description={`You’ve been invited as ${invitation.role.name}. Create your account to continue.`}
    >
      <Box
        component="form"
        noValidate
        aria-busy={isSubmitting}
        sx={{ width: '100%' }}
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <Stack spacing={5}>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack spacing={1}>
            <Typography variant="body2" sx={{ fontWeight: 650 }}>
              Account email
            </Typography>
            <Typography sx={{ overflowWrap: 'anywhere' }}>
              {invitation.email_address}
            </Typography>
          </Stack>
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
              id="invitee-first-name"
              label="First name"
              field={register('first_name')}
              errorMessage={errors.first_name?.message}
              autoComplete="given-name"
            />
            <LabeledField
              id="invitee-last-name"
              label="Last name"
              field={register('last_name')}
              errorMessage={errors.last_name?.message}
              autoComplete="family-name"
            />
          </Box>
          <LabeledField
            id="invitee-password"
            label="Password"
            field={register('password')}
            errorMessage={errors.password?.message}
            helperText="Use at least 12 characters."
            type="password"
            autoComplete="new-password"
          />
          <LabeledField
            id="invitee-password-confirmation"
            label="Confirm password"
            field={register('password_confirmation')}
            errorMessage={errors.password_confirmation?.message}
            type="password"
            autoComplete="new-password"
          />
          <Button variant="contained" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account…' : 'Create account'}
          </Button>
        </Stack>
      </Box>
    </OnboardingNotice>
  )
}
