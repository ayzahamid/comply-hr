import {
  Alert,
  Box,
  Button,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link as RouterLink, useLocation } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { workEmail, zodResolver } from '../../app/forms'
import type { Credentials } from './api'
import AuthFrame from './AuthFrame'

const schema = z.object({
  email_address: workEmail,
  password: z.string().min(1, 'Enter your password.'),
})

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'The email address or password is incorrect.'
    if (error.status === 429)
      return 'Too many sign-in attempts. Try again in a few minutes.'
    if (error.status === 403) return 'Your sign-in request expired. Try again.'
  }
  return 'Couldn’t sign in. Check your connection and try again.'
}

export default function LoginPage({
  onSignIn,
}: {
  onSignIn: (credentials: Credentials) => Promise<void>
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Credentials>({
    resolver: zodResolver(schema),
    defaultValues: { email_address: '', password: '' },
  })
  const { ref: emailRef, ...emailInput } = register('email_address')
  const { ref: passwordRef, ...passwordInput } = register('password')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const { state } = useLocation()
  const passwordChanged = state?.passwordChanged === true
  const invitationAccepted = state?.invitationAccepted === true
  const errorRef = useRef<HTMLDivElement>(null)
  const submitting = useRef(false)

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  async function submit(credentials: Credentials) {
    if (submitting.current) return
    submitting.current = true
    setError('')
    try {
      await onSignIn(credentials)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      submitting.current = false
    }
  }

  return (
    <AuthFrame>
      <Stack spacing={3} sx={{ mb: 9 }}>
        <Typography component="h1" variant="h1">
          Sign in to ComplyHR
        </Typography>
        <Typography color="text.secondary">
          Use your assigned work email and password.
        </Typography>
      </Stack>
      <Box
        component="form"
        noValidate
        aria-busy={isSubmitting}
        onSubmit={(event) => {
          void handleSubmit(submit)(event)
        }}
      >
        <Stack spacing={5}>
          {(passwordChanged || invitationAccepted) &&
            !error &&
            !isSubmitting && (
              <Alert severity="success">
                {invitationAccepted
                  ? 'Your account is ready. Sign in with your new password.'
                  : 'Password updated. Sign in with your new password.'}
              </Alert>
            )}
          {error && (
            <Alert severity="error" ref={errorRef} tabIndex={-1}>
              {error}
            </Alert>
          )}
          <Stack spacing={2}>
            <Typography
              component="label"
              htmlFor="login-email"
              variant="body2"
              sx={{ fontWeight: 650 }}
            >
              Work email
            </Typography>
            <TextField
              {...emailInput}
              inputRef={emailRef}
              id="login-email"
              type="email"
              placeholder="name@company.com"
              autoComplete="username"
              error={Boolean(errors.email_address)}
              helperText={errors.email_address?.message}
              slotProps={{ htmlInput: { 'aria-required': true } }}
            />
          </Stack>
          <Link
            component={RouterLink}
            to="/forgot-password"
            variant="body2"
            sx={{ alignSelf: 'flex-end' }}
          >
            Forgot password?
          </Link>
          <Stack spacing={2}>
            <Typography
              component="label"
              htmlFor="login-password"
              variant="body2"
              sx={{ fontWeight: 650 }}
            >
              Password
            </Typography>
            <TextField
              {...passwordInput}
              inputRef={passwordRef}
              id="login-password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              error={Boolean(errors.password)}
              helperText={errors.password?.message}
              slotProps={{
                htmlInput: { 'aria-required': true },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <Button
                        type="button"
                        size="small"
                        aria-label={visible ? 'Hide password' : 'Show password'}
                        onClick={() => setVisible(!visible)}
                        sx={{ minWidth: 48, minHeight: 36, px: 2 }}
                      >
                        {visible ? 'Hide' : 'Show'}
                      </Button>
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Stack>
          <Button variant="contained" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </Stack>
      </Box>
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ borderTop: 1, borderColor: 'divider', mt: 8, pt: 5 }}
      >
        Setting up a new organization?{' '}
        <Link component={RouterLink} to="/register">
          Register an organization
        </Link>
      </Typography>
    </AuthFrame>
  )
}
