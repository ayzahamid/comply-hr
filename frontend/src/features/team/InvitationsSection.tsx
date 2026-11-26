import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../app/api'
import RequestError from '../../app/RequestError'
import {
  invitationsKey,
  listInvitations,
  resendInvitation,
  revokeInvitation,
  type Invitation,
} from './api'
import { visuallyHidden } from '../../app/visuallyHidden'

const date = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})
const wideCell = { display: { xs: 'none', md: 'table-cell' } } as const

function failure(cause: unknown) {
  if (cause instanceof ApiError && cause.status === 429)
    return 'This invitation was resent recently. Wait a few minutes and try again.'
  if (cause instanceof ApiError && cause.status === 409)
    return 'This invitation is no longer outstanding.'
  if (cause instanceof ApiError && cause.permissionDenied)
    return 'You don’t have permission to manage this invitation.'
  return 'Couldn’t update the invitation. Try again.'
}

export default function InvitationsSection({
  canInvite,
  onNotice,
}: {
  canInvite: boolean
  onNotice: (message: string) => void
}) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: invitationsKey,
    queryFn: ({ signal }) => listInvitations(signal),
    retry: false,
  })
  const [busy, setBusy] = useState<number>()
  const [error, setError] = useState('')
  const [revoking, setRevoking] = useState<Invitation>()

  async function run(invitation: Invitation, action: 'resend' | 'revoke') {
    setBusy(invitation.id)
    setError('')
    try {
      if (action === 'resend') {
        await resendInvitation(invitation.id)
        onNotice(`Invitation resent to ${invitation.email_address}.`)
      } else {
        await revokeInvitation(invitation.id)
        setRevoking(undefined)
        onNotice(`Invitation to ${invitation.email_address} revoked.`)
      }
      await client.invalidateQueries({ queryKey: invitationsKey })
    } catch (cause) {
      setError(failure(cause))
      if (cause instanceof ApiError && cause.status === 409)
        void client.invalidateQueries({ queryKey: invitationsKey })
    } finally {
      setBusy(undefined)
    }
  }

  const rows = query.data?.data

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby="invitations-title"
      sx={{ minWidth: 0, overflow: 'hidden' }}
    >
      <Stack spacing={2} sx={{ p: { xs: 4, sm: 5 } }}>
        <Typography id="invitations-title" component="h2" variant="h6">
          Outstanding invitations
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Resending replaces the earlier link. Revoked links stop working
          immediately.
        </Typography>
        {error && !revoking && <Alert severity="error">{error}</Alert>}
      </Stack>
      {query.isPending && (
        <Typography role="status" sx={{ px: { xs: 4, sm: 5 }, pb: 5 }}>
          Loading invitations…
        </Typography>
      )}
      {query.isError && (
        <Box sx={{ px: { xs: 4, sm: 5 }, pb: 5 }}>
          <RequestError
            error={query.error}
            onRetry={() => void query.refetch()}
            loading={query.isFetching}
            resource="invitation"
          />
        </Box>
      )}
      {rows?.length === 0 && (
        <Typography color="text.secondary" sx={{ px: { xs: 4, sm: 5 }, pb: 5 }}>
          No outstanding invitations.
        </Typography>
      )}
      {rows && rows.length > 0 && (
        <TableContainer>
          <Table
            aria-labelledby="invitations-title"
            sx={{ '& th, & td': { px: { xs: 3, sm: 5 } } }}
          >
            <TableHead
              sx={{
                bgcolor: 'background.default',
                '& th': { fontWeight: 700 },
              }}
            >
              <TableRow>
                <TableCell scope="col">Email</TableCell>
                <TableCell scope="col" sx={wideCell}>
                  Role
                </TableCell>
                <TableCell scope="col">Status</TableCell>
                <TableCell scope="col" sx={wideCell}>
                  Expires
                </TableCell>
                {canInvite && (
                  <TableCell
                    scope="col"
                    align="right"
                    sx={{ position: 'relative' }}
                  >
                    <Box component="span" sx={visuallyHidden}>
                      Actions
                    </Box>
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((invitation) => (
                <TableRow key={invitation.id}>
                  <TableCell
                    component="th"
                    scope="row"
                    sx={{ overflowWrap: 'anywhere' }}
                  >
                    {invitation.email_address}
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ display: { xs: 'block', md: 'none' } }}
                    >
                      {invitation.role.name}
                    </Typography>
                  </TableCell>
                  <TableCell sx={wideCell}>{invitation.role.name}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={
                        invitation.status === 'expired' ? 'Expired' : 'Pending'
                      }
                      sx={{
                        fontWeight: 650,
                        ...(invitation.status === 'expired'
                          ? { bgcolor: '#E8EBE8', color: '#39483F' }
                          : { bgcolor: '#F5EDD3', color: '#654C16' }),
                      }}
                    />
                  </TableCell>
                  <TableCell sx={wideCell}>
                    {date.format(new Date(invitation.expires_at))}
                  </TableCell>
                  {canInvite && (
                    <TableCell align="right">
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1}
                        sx={{ justifyContent: 'flex-end' }}
                      >
                        <Button
                          size="small"
                          aria-label={`Resend invitation to ${invitation.email_address}`}
                          disabled={busy === invitation.id}
                          onClick={() => void run(invitation, 'resend')}
                        >
                          Resend
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          aria-label={`Revoke invitation to ${invitation.email_address}`}
                          disabled={busy === invitation.id}
                          onClick={() => {
                            setError('')
                            setRevoking(invitation)
                          }}
                        >
                          Revoke
                        </Button>
                      </Stack>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {revoking && (
        <Dialog
          open
          onClose={() => {
            if (busy === undefined) setRevoking(undefined)
          }}
          aria-labelledby="revoke-invitation-title"
          aria-describedby="revoke-invitation-description"
          fullWidth
          maxWidth="xs"
        >
          <DialogTitle id="revoke-invitation-title">
            Revoke invitation
          </DialogTitle>
          <DialogContent>
            <Stack spacing={4}>
              <DialogContentText id="revoke-invitation-description">
                <strong>{revoking.email_address}</strong> will no longer be able
                to use their invitation link. You can send a new invitation
                later.
              </DialogContentText>
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 5, pb: 5, flexWrap: 'wrap', gap: 2 }}>
            <Button
              autoFocus
              disabled={busy !== undefined}
              onClick={() => setRevoking(undefined)}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              color="error"
              disabled={busy !== undefined}
              onClick={() => void run(revoking, 'revoke')}
            >
              {busy !== undefined ? 'Revoking…' : 'Revoke invitation'}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Paper>
  )
}
