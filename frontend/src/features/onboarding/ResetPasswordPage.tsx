import { Alert, Box, Button, Stack } from '@mui/material'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { zodResolver } from '../../app/forms'
import LabeledField from '../authentication/LabeledField'
import { resetPassword } from './api'
import OnboardingNotice from './OnboardingNotice'
import { passwordFields, passwordsMatch } from './passwordFields'
import { useLinkToken } from './useLinkToken'

const schema = z
  .object(passwordFields)
  .refine(
    ({ password, password_confirmation }) => password === password_confirmation,
    passwordsMatch,
  )

export default function ResetPasswordPage({
  onReset,
}: {
  onReset: () => Promise<void>
}) {
  const token = useLinkToken()
  const navigate = useNavigate()
  const [invalid, setInvalid] = useState(!token)
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: '', password_confirmation: '' },
  })

  async function submit({
    password,
    password_confirmation,
  }: z.infer<typeof schema>) {
    if (!token) return
    setError('')
    try {
      await resetPassword(token, password, password_confirmation)
      await onReset()
      await navigate('/login', {
        replace: true,
        state: { passwordChanged: true },
      })
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'token_invalid') {
        setInvalid(true)
      } else if (cause instanceof ApiError && cause.fields) {
        for (const field of ['password', 'password_confirmation'] as const) {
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
        setError('Couldn’t change your password. Try again.')
      }
    }
  }

  return (
    <OnboardingNotice
      title="Reset your password"
      description={
        invalid ? undefined : 'Choose a new password for your ComplyHR account.'
      }
    >
      {invalid ? (
        <>
          <Alert severity="error">
            This reset link is invalid or has expired.
          </Alert>
          <Button component={Link} to="/forgot-password" variant="contained">
            Request a new link
          </Button>
        </>
      ) : (
        <Box
          component="form"
          noValidate
          aria-busy={isSubmitting}
          sx={{ width: '100%' }}
          onSubmit={(event) => void handleSubmit(submit)(event)}
        >
          <Stack spacing={5}>
            {error && <Alert severity="error">{error}</Alert>}
            <LabeledField
              id="new-password"
              label="New password"
              field={register('password')}
              errorMessage={errors.password?.message}
              helperText="Use at least 12 characters."
              type="password"
              autoComplete="new-password"
            />
            <LabeledField
              id="confirm-password"
              label="Confirm password"
              field={register('password_confirmation')}
              errorMessage={errors.password_confirmation?.message}
              type="password"
              autoComplete="new-password"
            />
            <Button variant="contained" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Updating…' : 'Reset password'}
            </Button>
          </Stack>
        </Box>
      )}
    </OnboardingNotice>
  )
}
