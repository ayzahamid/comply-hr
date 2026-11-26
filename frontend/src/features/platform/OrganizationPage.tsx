import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link as RouterLink, useParams } from 'react-router-dom'
import { ApiError } from '../../app/api'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import {
  getOrganization,
  organizationKey,
  organizationsKey,
  updateOrganization,
  type LifecycleAction,
  type OrganizationDetails,
} from './api'
import OrganizationStatus from './OrganizationStatus'
import PlatformRequestError from './PlatformRequestError'

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' })

const actions = {
  approve: {
    label: 'Approve organization',
    confirm: 'Confirm approval',
    success: 'Organization approved.',
    description:
      'The organization will become active. Its initial administrator will receive an email and can sign in.',
  },
  reject: {
    label: 'Reject registration',
    confirm: 'Confirm rejection',
    success: 'Registration rejected.',
    description:
      'The registration will be declined and the initial administrator notified. A rejected registration cannot be reactivated.',
  },
  suspend: {
    label: 'Suspend organization',
    confirm: 'Confirm suspension',
    success: 'Organization suspended.',
    description:
      'Organization members will lose access and their existing sessions will be revoked.',
  },
  reactivate: {
    label: 'Reactivate organization',
    confirm: 'Confirm reactivation',
    success: 'Organization reactivated.',
    description:
      'Eligible organization members can sign in again with a new session.',
  },
} satisfies Record<
  LifecycleAction,
  { label: string; confirm: string; success: string; description: string }
>

function Details({
  title,
  rows,
}: {
  title: string
  rows: [string, ReactNode][]
}) {
  return (
    <Paper
      variant="outlined"
      component="section"
      sx={{ p: { xs: 5, sm: 7 }, minWidth: 0 }}
    >
      <Typography component="h2" variant="h6" sx={{ mb: 5 }}>
        {title}
      </Typography>
      <Box component="dl" sx={{ m: 0 }}>
        {rows.map(([label, value]) => (
          <Box
            key={label}
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'minmax(0, 2fr) minmax(0, 3fr)',
              },
              gap: 1.5,
              py: 3,
              borderTop: 1,
              borderColor: 'divider',
            }}
          >
            <Typography component="dt" variant="body2" color="text.secondary">
              {label}
            </Typography>
            <Typography
              component="dd"
              variant="body2"
              sx={{ m: 0, fontWeight: 600, overflowWrap: 'anywhere' }}
            >
              {value}
            </Typography>
          </Box>
        ))}
      </Box>
    </Paper>
  )
}

function availableActions(
  organization: OrganizationDetails,
  user: AuthenticatedUser,
): LifecycleAction[] {
  if (
    organization.status === 'pending' &&
    hasPermission(user, 'platform.organizations.review')
  ) {
    return organization.approval_ready ? ['approve', 'reject'] : ['reject']
  }
  if (hasPermission(user, 'platform.organizations.manage_status')) {
    if (organization.status === 'active') return ['suspend']
    if (organization.status === 'suspended') return ['reactivate']
  }
  return []
}

export default function OrganizationPage({
  user,
}: {
  user: AuthenticatedUser
}) {
  const id = useParams().id ?? ''
  const client = useQueryClient()
  const key = organizationKey(id)
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getOrganization(id, signal),
    retry: false,
  })
  const [selected, setSelected] = useState<LifecycleAction>()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const mutation = useMutation({
    mutationFn: (action: LifecycleAction) =>
      updateOrganization(id, action, reason),
  })
  const back = (
    <Link
      component={RouterLink}
      to="/platform/organizations"
      sx={{ alignSelf: 'flex-start', fontWeight: 650 }}
    >
      Back to organizations
    </Link>
  )

  function open(action: LifecycleAction) {
    setReason('')
    setError('')
    setSuccess('')
    setSelected(action)
  }

  async function confirm() {
    if (!selected || mutation.isPending) return
    setError('')
    try {
      const updated = await mutation.mutateAsync(selected)
      await client.cancelQueries({ queryKey: key, exact: true })
      client.setQueryData(key, updated)
      void client.invalidateQueries({ queryKey: organizationsKey })
      setSelected(undefined)
      setSuccess(actions[selected].success)
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        (cause.permissionDenied || cause.status === 401)
      ) {
        void client.invalidateQueries({ queryKey: ['session'] })
      }
      if (cause instanceof ApiError && cause.status === 409)
        void query.refetch()
      setError(
        cause instanceof ApiError && cause.permissionDenied
          ? 'You don’t have permission to make this change.'
          : cause instanceof ApiError && cause.status === 409
            ? 'This change is no longer available. Check the current organization status.'
            : 'Couldn’t update the organization. Try again.',
      )
    }
  }

  if (query.isPending)
    return (
      <Stack spacing={5}>
        {back}
        <Typography role="status">Loading organization…</Typography>
      </Stack>
    )
  if (query.isError)
    return (
      <Stack spacing={5}>
        {back}
        <PlatformRequestError
          error={query.error}
          onRetry={() => void query.refetch()}
          loading={query.isFetching}
        />
      </Stack>
    )

  const organization = query.data
  const admin = organization.initial_admin
  const available = availableActions(organization, user)
  const action = selected ? actions[selected] : undefined
  const reasons = selected
    ? Object.entries(organization.lifecycle_reasons[selected] ?? {})
    : []

  return (
    <Stack spacing={6}>
      {back}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={4}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
        }}
      >
        <Typography
          component="h1"
          variant="h1"
          sx={{ overflowWrap: 'anywhere', minWidth: 0 }}
        >
          {organization.name}
        </Typography>
        <OrganizationStatus status={organization.status} />
      </Stack>
      {success && <Alert severity="success">{success}</Alert>}
      <Box
        sx={{
          display: 'grid',
          gap: 5,
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            lg: 'minmax(0, 1fr) minmax(0, 1fr)',
          },
        }}
      >
        <Details
          title="Organization details"
          rows={[
            ['Industry', organization.industry],
            ['Country', organization.country_name],
            ['Reporting currency', organization.reporting_currency],
            ['Registered', date.format(new Date(organization.created_at))],
            [
              'Last status change',
              organization.status_changed_at
                ? date.format(new Date(organization.status_changed_at))
                : 'Registration',
            ],
          ]}
        />
        <Details
          title="Initial administrator"
          rows={
            admin
              ? [
                  ['Administrator', admin.first_name + ' ' + admin.last_name],
                  ['Work email', admin.email_address],
                  [
                    'Email verification',
                    admin.verified ? 'Verified' : 'Awaiting verification',
                  ],
                ]
              : [['Administrator', 'No initial administrator recorded']]
          }
        />
      </Box>
      {(organization.status === 'pending' || available.length > 0) && (
        <Paper
          component="section"
          variant="outlined"
          sx={{ p: { xs: 5, sm: 7 } }}
        >
          <Stack spacing={4}>
            <Typography component="h2" variant="h6">
              Organization access
            </Typography>
            {organization.status === 'pending' &&
              !organization.approval_ready && (
                <Typography color="text.secondary">
                  The initial administrator must verify their email and be able
                  to manage access before approval.
                </Typography>
              )}
            {available.length > 0 && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
                {available.map((option) => (
                  <Button
                    key={option}
                    variant={
                      option === 'approve' || option === 'reactivate'
                        ? 'contained'
                        : 'outlined'
                    }
                    color={
                      option === 'reject' || option === 'suspend'
                        ? 'error'
                        : 'primary'
                    }
                    onClick={() => open(option)}
                  >
                    {actions[option].label}
                  </Button>
                ))}
              </Stack>
            )}
          </Stack>
        </Paper>
      )}
      {selected && action && (
        <Dialog
          open
          onClose={() => {
            if (!mutation.isPending) setSelected(undefined)
          }}
          aria-labelledby="lifecycle-action-title"
          aria-describedby="lifecycle-action-description"
          fullWidth
          maxWidth="xs"
        >
          <DialogTitle id="lifecycle-action-title">{action.label}</DialogTitle>
          <DialogContent>
            <Stack spacing={4}>
              <DialogContentText id="lifecycle-action-description">
                <strong>{organization.name}</strong>. {action.description}
              </DialogContentText>
              {reasons.length > 0 && (
                <TextField
                  id="lifecycle-reason"
                  label="Reason"
                  select
                  value={reason}
                  disabled={mutation.isPending}
                  onChange={(event) => setReason(event.target.value)}
                  slotProps={{
                    select: { native: true },
                    inputLabel: { shrink: true },
                  }}
                >
                  <option value="">Select a reason</option>
                  {reasons.map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </TextField>
              )}
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 5, pb: 5, flexWrap: 'wrap', gap: 2 }}>
            <Button
              autoFocus
              disabled={mutation.isPending}
              onClick={() => setSelected(undefined)}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              color={
                selected === 'reject' || selected === 'suspend'
                  ? 'error'
                  : 'primary'
              }
              onClick={() => void confirm()}
              disabled={
                mutation.isPending ||
                (reasons.length > 0 && !reason) ||
                !available.includes(selected)
              }
            >
              {mutation.isPending ? 'Saving…' : action.confirm}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Stack>
  )
}
