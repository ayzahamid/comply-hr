import { Alert, Button } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../../app/api'
import { verifyEmail } from './api'
import OnboardingNotice from './OnboardingNotice'
import { useLinkToken } from './useLinkToken'

export default function VerificationPage() {
  const token = useLinkToken()
  const [invalid, setInvalid] = useState(!token)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const client = useQueryClient()
  const navigate = useNavigate()

  async function verify() {
    if (!token || pending) return
    setPending(true)
    setError('')
    try {
      const status = await verifyEmail(token)
      client.setQueryData(['onboarding-status'], status)
      await navigate('/registration/status', {
        replace: true,
        state: { verified: true },
      })
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'token_invalid')
        setInvalid(true)
      else setError('Couldn’t verify your email. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <OnboardingNotice
      title="Verify your email"
      description={
        invalid
          ? undefined
          : 'Confirm your work email to continue your organization registration.'
      }
    >
      {invalid ? (
        <>
          <Alert severity="error">
            This verification link is invalid or has expired.
          </Alert>
          <Button component={Link} to="/login" variant="outlined">
            Sign in to resend
          </Button>
        </>
      ) : (
        <>
          {error && <Alert severity="error">{error}</Alert>}
          <Button
            variant="contained"
            onClick={() => void verify()}
            disabled={pending}
          >
            {pending ? 'Verifying…' : 'Verify email'}
          </Button>
        </>
      )}
    </OnboardingNotice>
  )
}
