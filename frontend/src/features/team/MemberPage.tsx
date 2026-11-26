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
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link as RouterLink, useParams } from 'react-router-dom'
import { ApiError } from '../../app/api'
import DetailsPanel from '../../app/DetailsPanel'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import {
  accessErrors,
  assignRole,
  changeMemberStatus,
  getMember,
  listRoles,
  memberKey,
  memberStatusLabels,
  rolesKey,
  teamKey,
  type TeamMember,
} from './api'
import MemberStatusChip from './MemberStatusChip'
import PermissionOverrides from './PermissionOverrides'

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' })

type Confirmation = {
  title: string
  description: ReactNode
  confirm: string
  destructive?: boolean
  run: () => Promise<string>
}

function failure(cause: unknown) {
  if (cause instanceof ApiError && cause.code && accessErrors[cause.code])
    return accessErrors[cause.code]
  return 'Couldn’t save the change. Try again.'
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper component="section" variant="outlined" sx={{ p: { xs: 5, sm: 7 } }}>
      <Stack spacing={4}>
        <Typography component="h2" variant="h6">
          {title}
        </Typography>
        {children}
      </Stack>
    </Paper>
  )
}

export default function MemberPage({ user }: { user: AuthenticatedUser }) {
  const id = useParams().id ?? ''
  const client = useQueryClient()
  const key = memberKey(id)
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getMember(id, signal),
    retry: false,
  })
  const member = query.data
  const canManage =
    hasPermission(user, 'users.manage') && member?.id !== user.id
  const roles = useQuery({
    queryKey: rolesKey,
    queryFn: ({ signal }) => listRoles(signal),
    enabled: canManage && hasPermission(user, 'roles.read'),
    retry: false,
  })
  const [roleId, setRoleId] = useState('')
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const back = (
    <Link
      component={RouterLink}
      to="/team"
      sx={{ alignSelf: 'flex-start', fontWeight: 650 }}
    >
      Back to team
    </Link>
  )

  if (query.isPending)
    return (
      <Stack spacing={5}>
        {back}
        <Typography role="status">Loading team member…</Typography>
      </Stack>
    )
  if (query.isError || !member)
    return (
      <Stack spacing={5}>
        {back}
        <RequestError
          error={query.error ?? new Error('Missing member')}
          onRetry={() => void query.refetch()}
          loading={query.isFetching}
          resource="team member"
        />
      </Stack>
    )

  const selectedRole = roles.data?.find(
    (role) => String(role.id) === (roleId || String(member.role?.id ?? '')),
  )
  const currentRole = roles.data?.find((role) => role.id === member.role?.id)
  const fullName = `${member.first_name} ${member.last_name}`

  async function perform(run: () => Promise<string>) {
    if (pending) return
    setPending(true)
    setError('')
    setNotice('')
    try {
      setNotice(await run())
      setConfirmation(undefined)
      void client.invalidateQueries({ queryKey: teamKey })
    } catch (cause) {
      setError(failure(cause))
      if (cause instanceof ApiError && cause.permissionDenied)
        void client.invalidateQueries({ queryKey: ['session'] })
    } finally {
      setPending(false)
    }
  }

  function open(next: Confirmation) {
    setError('')
    setNotice('')
    setConfirmation(next)
  }

  function saveRole() {
    if (!selectedRole) return
    const administratorChange =
      selectedRole.protected || Boolean(currentRole?.protected)
    const run = async () => {
      await assignRole(member!.id, selectedRole.id, administratorChange)
      setRoleId('')
      return 'Role updated.'
    }
    if (administratorChange) {
      open({
        title: 'Change administrator access',
        description: (
          <>
            <strong>{fullName}</strong> will{' '}
            {selectedRole.protected ? 'gain' : 'lose'} full administrator
            access, including team and role management.
          </>
        ),
        confirm: 'Confirm role change',
        run,
      })
    } else {
      void perform(run)
    }
  }

  const statusAction: Confirmation =
    member.status === 'inactive'
      ? {
          title: 'Reactivate account',
          description: (
            <>
              <strong>{fullName}</strong> will be able to sign in again with a
              new session.
            </>
          ),
          confirm: 'Confirm reactivation',
          run: async () => {
            update(await changeMemberStatus(member.id, 'active'))
            return 'Account reactivated.'
          },
        }
      : {
          title: 'Deactivate account',
          description: (
            <>
              <strong>{fullName}</strong> will lose access immediately and their
              existing sessions will end. Their history is kept.
            </>
          ),
          confirm: 'Confirm deactivation',
          destructive: true,
          run: async () => {
            update(await changeMemberStatus(member.id, 'inactive'))
            return 'Account deactivated.'
          },
        }

  function update(updated: TeamMember) {
    client.setQueryData(key, updated)
  }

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
          {fullName}
        </Typography>
        <MemberStatusChip status={member.status} />
      </Stack>
      {notice && (
        <Alert severity="success" role="status">
          {notice}
        </Alert>
      )}
      {error && !confirmation && <Alert severity="error">{error}</Alert>}
      <DetailsPanel
        title="Account details"
        rows={[
          ['Work email', member.email_address],
          ['Role', member.role?.name ?? 'No role assigned'],
          ['Account status', memberStatusLabels[member.status]],
          [
            'Email verification',
            member.verified ? 'Verified' : 'Awaiting verification',
          ],
          ['Joined', date.format(new Date(member.created_at))],
        ]}
      />
      {canManage && roles.data && (
        <Section title="Role">
          <Typography color="text.secondary">
            The role sets this member’s default permissions. Changes apply on
            their next request.
          </Typography>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={3}
            sx={{ alignItems: { sm: 'flex-end' } }}
          >
            <TextField
              id="member-role"
              label="Assigned role"
              select
              value={roleId || String(member.role?.id ?? '')}
              onChange={(event) => setRoleId(event.target.value)}
              slotProps={{
                select: { native: true },
                inputLabel: { shrink: true },
              }}
              sx={{ minWidth: { sm: 260 } }}
            >
              {!member.role && <option value="">No role assigned</option>}
              {roles.data.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </TextField>
            <Button
              variant="outlined"
              disabled={
                pending || !selectedRole || selectedRole.id === member.role?.id
              }
              onClick={saveRole}
            >
              Save role
            </Button>
          </Stack>
        </Section>
      )}
      {canManage && (
        <Section title="Account access">
          <Typography color="text.secondary">
            {member.status === 'inactive'
              ? 'This account cannot sign in.'
              : 'Deactivating ends existing sessions and blocks sign in.'}
          </Typography>
          <Box>
            <Button
              variant="outlined"
              color={member.status === 'inactive' ? 'primary' : 'error'}
              onClick={() => open(statusAction)}
            >
              {statusAction.title}
            </Button>
          </Box>
        </Section>
      )}
      {hasPermission(user, 'users.read') &&
        hasPermission(user, 'roles.read') && (
          <PermissionOverrides
            memberId={member.id}
            editable={
              hasPermission(user, 'roles.manage') && member.id !== user.id
            }
          />
        )}
      {confirmation && (
        <Dialog
          open
          onClose={() => {
            if (!pending) setConfirmation(undefined)
          }}
          aria-labelledby="member-action-title"
          aria-describedby="member-action-description"
          fullWidth
          maxWidth="xs"
        >
          <DialogTitle id="member-action-title">
            {confirmation.title}
          </DialogTitle>
          <DialogContent>
            <Stack spacing={4}>
              <DialogContentText id="member-action-description">
                {confirmation.description}
              </DialogContentText>
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 5, pb: 5, flexWrap: 'wrap', gap: 2 }}>
            <Button
              autoFocus
              disabled={pending}
              onClick={() => setConfirmation(undefined)}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              color={confirmation.destructive ? 'error' : 'primary'}
              disabled={pending}
              onClick={() => void perform(confirmation.run)}
            >
              {pending ? 'Saving…' : confirmation.confirm}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Stack>
  )
}
