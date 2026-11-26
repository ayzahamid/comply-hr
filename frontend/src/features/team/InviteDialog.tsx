import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
} from '@mui/material'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { zodResolver } from '../../app/forms'
import LabeledField from '../authentication/LabeledField'
import { createInvitation, type Role } from './api'

const schema = z.object({
  email_address: z
    .string()
    .trim()
    .min(1, 'Enter a work email.')
    .max(254, 'Use an email address with 254 characters or fewer.')
    .pipe(z.email('Enter a valid email address.')),
  role_id: z.string().min(1, 'Choose a role.'),
})

type Fields = z.infer<typeof schema>

const emailErrors: Record<string, string> = {
  email_unavailable: 'This email address can’t be invited.',
  invitation_pending:
    'An invitation is already outstanding for this email. Resend it from the list.',
}

export default function InviteDialog({
  roles,
  onClose,
  onInvited,
}: {
  roles: Role[]
  onClose: () => void
  onInvited: (email: string) => void
}) {
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: { email_address: '', role_id: '' },
  })

  async function submit({ email_address, role_id }: Fields) {
    setError('')
    try {
      const invitation = await createInvitation(email_address, Number(role_id))
      onInvited(invitation.email_address)
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : undefined
      const fieldMessage =
        (code && emailErrors[code]) ??
        (cause instanceof ApiError
          ? cause.fields?.email_address?.[0]
          : undefined)
      if (fieldMessage) {
        setFieldError(
          'email_address',
          { type: 'server', message: fieldMessage },
          { shouldFocus: true },
        )
      } else {
        setError(
          cause instanceof ApiError && cause.permissionDenied
            ? 'You don’t have permission to invite members to this role.'
            : 'Couldn’t send the invitation. Try again.',
        )
      }
    }
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
      aria-labelledby="invite-member-title"
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id="invite-member-title">Invite member</DialogTitle>
      <Box
        component="form"
        noValidate
        aria-busy={isSubmitting}
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <DialogContent>
          <Stack spacing={5}>
            {error && <Alert severity="error">{error}</Alert>}
            <LabeledField
              id="invite-email"
              label="Work email"
              field={register('email_address')}
              errorMessage={errors.email_address?.message}
              helperText="The invitation link expires in 72 hours."
              type="email"
              autoComplete="off"
            />
            <LabeledField
              id="invite-role"
              label="Role"
              select
              field={register('role_id')}
              errorMessage={errors.role_id?.message}
              slotProps={{ select: { native: true } }}
            >
              <option value="">Choose a role</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </LabeledField>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 5, pb: 5, flexWrap: 'wrap', gap: 2 }}>
          <Button disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Sending…' : 'Send invitation'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}
