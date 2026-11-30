import {
  Alert,
  Box,
  Button,
  Link,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import PaginationBar from '../../app/PaginationBar'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import {
  invitationsKey,
  listMembers,
  listRoles,
  memberStatuses,
  memberStatusLabels,
  membersKey,
  rolesKey,
  type MemberFilters,
} from './api'
import InvitationsSection from './InvitationsSection'
import InviteDialog from './InviteDialog'
import MemberStatusChip from './MemberStatusChip'

const initial: MemberFilters = { query: '', status: '', roleId: '', page: 1 }
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const wideCell = { display: { xs: 'none', md: 'table-cell' } } as const

export default function TeamPage({ user }: { user: AuthenticatedUser }) {
  const client = useQueryClient()
  const canInvite = hasPermission(user, 'users.invite')
  const canReadRoles = hasPermission(user, 'roles.read')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(initial)
  const [notice, setNotice] = useState('')
  const [inviting, setInviting] = useState(false)
  const members = useQuery({
    queryKey: [...membersKey, filters],
    queryFn: ({ signal }) => listMembers(filters, signal),
    retry: false,
  })
  const roles = useQuery({
    queryKey: rolesKey,
    queryFn: ({ signal }) => listRoles(signal),
    enabled: canReadRoles,
    retry: false,
  })
  const rows = members.data?.data
  const filtered = Boolean(filters.query || filters.status || filters.roleId)

  function update(changes: Partial<MemberFilters>) {
    setFilters({ ...filters, ...changes, page: changes.page ?? 1 })
  }

  return (
    <Stack spacing={7}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={4}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'flex-end' },
          justifyContent: 'space-between',
        }}
      >
        <Stack spacing={3}>
          <Typography variant="h1" component="h1">
            Team
          </Typography>
          <Typography color="text.secondary">
            Manage who can sign in to your organization and what they can do.
          </Typography>
        </Stack>
        {canInvite && roles.data && (
          <Button
            variant="contained"
            onClick={() => {
              setNotice('')
              setInviting(true)
            }}
            sx={{ flexShrink: 0 }}
          >
            Invite member
          </Button>
        )}
      </Stack>
      {notice && (
        <Alert severity="success" role="status">
          {notice}
        </Alert>
      )}
      <Paper variant="outlined" sx={{ minWidth: 0, overflow: 'hidden' }}>
        <Box
          component="form"
          role="search"
          onSubmit={(event) => {
            event.preventDefault()
            update({ query: search.trim() })
          }}
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr) auto',
              sm: 'minmax(0, 360px) auto minmax(150px, 190px) minmax(150px, 190px)',
            },
            justifyContent: 'start',
            gap: 3,
            p: { xs: 4, sm: 5 },
            alignItems: 'center',
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <TextField
            label="Search members"
            id="member-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 150 } }}
            size="small"
            sx={{ minWidth: 0 }}
          />
          <Button variant="outlined" type="submit">
            Search
          </Button>
          <TextField
            id="member-status-filter"
            label="Status"
            select
            size="small"
            value={filters.status}
            onChange={(event) =>
              update({ status: event.target.value as MemberFilters['status'] })
            }
            slotProps={{
              select: { native: true },
              inputLabel: { shrink: true },
            }}
            sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
          >
            <option value="">All statuses</option>
            {memberStatuses.map((status) => (
              <option key={status} value={status}>
                {memberStatusLabels[status]}
              </option>
            ))}
          </TextField>
          {roles.data && (
            <TextField
              id="member-role-filter"
              label="Role"
              select
              size="small"
              value={filters.roleId}
              onChange={(event) => update({ roleId: event.target.value })}
              slotProps={{
                select: { native: true },
                inputLabel: { shrink: true },
              }}
              sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
            >
              <option value="">All roles</option>
              {roles.data.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </TextField>
          )}
        </Box>
        {members.isPending && (
          <Typography sx={{ p: 6 }} role="status">
            Loading team members…
          </Typography>
        )}
        {members.isError && (
          <Box sx={{ p: 6 }}>
            <RequestError
              error={members.error}
              onRetry={() => void members.refetch()}
              loading={members.isFetching}
              resource="team"
            />
          </Box>
        )}
        {rows?.length === 0 && (
          <Stack
            spacing={3}
            sx={{ p: { xs: 5, sm: 8 }, alignItems: 'flex-start' }}
          >
            <Typography component="h2" variant="h6">
              No members match these filters
            </Typography>
            {filtered && (
              <Button
                variant="outlined"
                onClick={() => {
                  setSearch('')
                  setFilters(initial)
                }}
              >
                Clear filters
              </Button>
            )}
          </Stack>
        )}
        {rows && rows.length > 0 && (
          <TableContainer>
            <Table
              aria-label="Team members"
              sx={{ '& th, & td': { px: { xs: 3, sm: 5 } } }}
            >
              <TableHead
                sx={{
                  bgcolor: 'background.default',
                  '& th': { fontWeight: 700 },
                }}
              >
                <TableRow>
                  <TableCell scope="col">Name</TableCell>
                  <TableCell scope="col" sx={wideCell}>
                    Email
                  </TableCell>
                  <TableCell scope="col" sx={wideCell}>
                    Role
                  </TableCell>
                  <TableCell scope="col">Status</TableCell>
                  <TableCell scope="col" sx={wideCell}>
                    Joined
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((member) => (
                  <TableRow key={member.id} hover>
                    <TableCell
                      component="th"
                      scope="row"
                      sx={{ overflowWrap: 'anywhere' }}
                    >
                      <Link
                        component={RouterLink}
                        to={`/team/${member.id}`}
                        underline="hover"
                        sx={{ fontWeight: 700 }}
                      >
                        {member.first_name} {member.last_name}
                      </Link>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ display: { xs: 'block', md: 'none' } }}
                      >
                        {member.role?.name ?? 'No role'} ·{' '}
                        {member.email_address}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ ...wideCell, overflowWrap: 'anywhere' }}>
                      {member.email_address}
                    </TableCell>
                    <TableCell sx={wideCell}>
                      {member.role?.name ?? 'No role assigned'}
                    </TableCell>
                    <TableCell>
                      <MemberStatusChip status={member.status} />
                    </TableCell>
                    <TableCell sx={wideCell}>
                      {date.format(new Date(member.created_at))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {members.data && (
          <PaginationBar
            meta={members.data.meta}
            noun={['member', 'members']}
            onPage={(page) => update({ page })}
          />
        )}
      </Paper>
      <InvitationsSection canInvite={canInvite} onNotice={setNotice} />
      {inviting && roles.data && (
        <InviteDialog
          roles={roles.data}
          onClose={() => setInviting(false)}
          onInvited={(email) => {
            setInviting(false)
            setNotice(`Invitation sent to ${email}.`)
            void client.invalidateQueries({ queryKey: invitationsKey })
          }}
        />
      )}
    </Stack>
  )
}
