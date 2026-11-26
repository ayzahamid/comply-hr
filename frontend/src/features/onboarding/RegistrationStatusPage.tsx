import { Alert, Button, Stack } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ApiError } from '../../app/api'
import { registrationStatus, resendVerification } from './api'
import OnboardingNotice from './OnboardingNotice'

const descriptions = {
  email_unverified: {
    title: 'Verify your work email',
    detail: 'Verify your email before your organization can be reviewed.',
  },
  organization_pending: {
    title: 'Awaiting approval',
    detail: 'We’ll email you when the review is complete.',
  },
  organization_rejected: {
    title: 'Registration declined',
    detail:
      'Contact your ComplyHR support contact if you have questions about the decision.',
  },
  organization_suspended: {
    title: 'Organization suspended',
    detail:
      'Workspace access is paused. Contact your ComplyHR support contact for assistance.',
  },
  organization_active: {
    title: 'Your organization is active',
    detail: 'Sign in to open your workspace.',
  },
}

export default function RegistrationStatusPage({
  onSignOut,
}: {
  onSignOut: () => Promise<void>
}) {
  const query = useQuery({
    queryKey: ['onboarding-status'],
    queryFn: ({ signal }) => registrationStatus(signal),
    retry: false,
  })
  const verified = useLocation().state?.verified === true
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ success: boolean; message: string }>()

  async function resend() {
    if (sending) return
    setSending(true)
    setResult(undefined)
    try {
      await resendVerification()
      setResult({ success: true, message: 'Verification email requested.' })
    } catch (error) {
      setResult({
        success: false,
        message:
          error instanceof ApiError && error.status === 429
            ? 'Too many requests. Wait before requesting another link.'
            : 'Couldn’t request the email. Try again.',
      })
    } finally {
      setSending(false)
    }
  }

  async function signOut() {
    try {
      await onSignOut()
    } catch {
      setResult({ success: false, message: 'Couldn’t sign out. Try again.' })
    }
  }

  if (query.isPending)
    return (
      <OnboardingNotice
        title="Checking registration"
        description="Loading your organization status…"
      />
    )
  if (query.isError) {
    const unauthenticated =
      query.error instanceof ApiError && query.error.status === 401
    return (
      <OnboardingNotice title="Registration status">
        <Alert severity={unauthenticated ? 'info' : 'error'}>
          {unauthenticated
            ? 'Sign in to check your registration.'
            : 'Couldn’t check your registration. Try again.'}
        </Alert>
        {unauthenticated ? (
          <Button component={Link} to="/login" variant="contained">
            Sign in
          </Button>
        ) : (
          <Button
            onClick={() => void query.refetch()}
            variant="outlined"
            disabled={query.isFetching}
          >
            Try again
          </Button>
        )}
      </OnboardingNotice>
    )
  }

  const status = query.data
  const { title, detail } = descriptions[status.status]
  return (
    <OnboardingNotice
      title={title}
      description={status.organization.name + '. ' + detail}
    >
      {verified && <Alert severity="success">Email verified.</Alert>}
      {result && (
        <Alert severity={result.success ? 'success' : 'error'}>
          {result.message}
        </Alert>
      )}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
        {status.can_resend_verification && (
          <Button
            variant="contained"
            onClick={() => void resend()}
            disabled={sending}
          >
            {sending ? 'Requesting…' : 'Resend verification email'}
          </Button>
        )}
        {status.status === 'organization_active' ? (
          <Button component={Link} to="/login" variant="contained">
            Sign in
          </Button>
        ) : (
          <Button variant="outlined" onClick={() => void signOut()}>
            Sign out
          </Button>
        )}
      </Stack>
    </OnboardingNotice>
  )
}
