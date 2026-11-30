import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
} from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { zodResolver } from '../../app/forms'
import type { AuthenticatedUser } from '../authentication/api'
import LabeledField from '../authentication/LabeledField'
import { startImpersonation, type OrganizationMember } from './api'

const schema = z.object({
  reason_code: z.string().min(1, 'Choose a reason.'),
  password: z.string().min(1, 'Enter your password.'),
})

type Fields = z.infer<typeof schema>

function failureMessage(cause: unknown) {
  if (!(cause instanceof ApiError)) return 'Couldn’t start viewing. Try again.'
  if (cause.status === 404 || cause.code === 'impersonation_target_ineligible')
    return 'This member can’t be viewed now. Refresh the team list and try again.'
  if (cause.status === 429)
    return 'Too many attempts. Wait a few minutes and try again.'
  if (cause.permissionDenied)
    return 'You don’t have permission to view as organization members.'
  return 'Couldn’t start viewing. Try again.'
}

export default function ViewAsDialog({
  member,
  organizationName,
  reasons,
  onClose,
  onStarted,
}: {
  member: OrganizationMember
  organizationName: string
  reasons: Record<string, string>
  onClose: () => void
  onStarted: (user: AuthenticatedUser) => Promise<void>
}) {
  const client = useQueryClient()
  const [error, setError] = useState('')
  const name = `${member.first_name} ${member.last_name}`
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: { reason_code: '', password: '' },
  })

  async function submit({ reason_code, password }: Fields) {
    setError('')
    let user: AuthenticatedUser
    try {
      user = await startImpersonation(member.id, reason_code, password)
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.code === 'reauthentication_failed'
      ) {
        setFieldError(
          'password',
          { type: 'server', message: 'The password is incorrect.' },
          { shouldFocus: true },
        )
        return
      }
      if (
        cause instanceof ApiError &&
        (cause.permissionDenied || cause.status === 401)
      )
        void client.invalidateQueries({ queryKey: ['session'] })
      setError(failureMessage(cause))
      return
    }
    await onStarted(user)
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
      aria-labelledby="view-as-title"
      aria-describedby="view-as-description"
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id="view-as-title">View as {name}</DialogTitle>
      <Box
        component="form"
        noValidate
        aria-busy={isSubmitting}
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <DialogContent>
          <Stack spacing={5}>
            <DialogContentText id="view-as-description">
              You’ll see <strong>{organizationName}</strong> as {name} sees it.
              The session is read-only, never shows salaries, ends after 15
              minutes, and is audited.
            </DialogContentText>
            {error && <Alert severity="error">{error}</Alert>}
            <LabeledField
              id="view-as-reason"
              label="Reason"
              select
              field={register('reason_code')}
              errorMessage={errors.reason_code?.message}
              slotProps={{ select: { native: true } }}
            >
              <option value="">Choose a reason</option>
              {Object.entries(reasons).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </LabeledField>
            <LabeledField
              id="view-as-password"
              label="Your password"
              type="password"
              autoComplete="current-password"
              field={register('password')}
              errorMessage={errors.password?.message}
              helperText="Confirm it’s you before viewing as another user."
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Starting…' : 'Start'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}
