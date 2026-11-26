import { Alert, Box, Button, Stack } from '@mui/material'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { workEmail, zodResolver } from '../../app/forms'
import LabeledField from '../authentication/LabeledField'
import { requestPasswordReset } from './api'
import OnboardingNotice from './OnboardingNotice'

const schema = z.object({ email_address: workEmail })

export default function ForgotPasswordPage() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email_address: '' },
  })
  const [complete, setComplete] = useState(false)
  const [error, setError] = useState('')

  async function submit({ email_address }: z.infer<typeof schema>) {
    setError('')
    try {
      await requestPasswordReset(email_address)
      setComplete(true)
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 429
          ? 'Too many requests. Wait before requesting another link.'
          : 'Couldn’t request a reset link. Try again.',
      )
    }
  }

  if (complete)
    return (
      <OnboardingNotice
        title="Check your inbox"
        description="If an account matches that email, you’ll receive a password reset link."
      >
        <Button component={Link} to="/login" variant="outlined">
          Return to sign in
        </Button>
      </OnboardingNotice>
    )

  return (
    <OnboardingNotice
      title="Forgot your password?"
      description="Enter your work email to request a password reset link."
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
          <LabeledField
            id="recovery-email"
            label="Work email"
            field={register('email_address')}
            errorMessage={errors.email_address?.message}
            type="email"
            autoComplete="email"
          />
          <Button type="submit" variant="contained" disabled={isSubmitting}>
            {isSubmitting ? 'Requesting…' : 'Send reset link'}
          </Button>
        </Stack>
      </Box>
      <Button component={Link} to="/login">
        Back to sign in
      </Button>
    </OnboardingNotice>
  )
}
