import {
  Alert,
  Box,
  Button,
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
  accessKey,
  delegationError,
  getAccess,
  groupPermissions,
  listPermissions,
  permissionsKey,
  updateOverrides,
  type MemberAccess,
  type Override,
  type Permission,
} from './api'
import { LoadingState } from '../../app/Loading'

const options: [Override, string][] = [
  ['inherit', 'Inherit'],
  ['allow', 'Allow'],
  ['deny', 'Deny'],
]

function OverrideTable({
  memberId,
  access,
  catalog,
  editable,
}: {
  memberId: number
  access: MemberAccess
  catalog: Permission[]
  editable: boolean
}) {
  const client = useQueryClient()
  const [draft, setDraft] = useState<Record<string, Override>>({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const current = (key: string): Override => access.overrides[key] ?? 'inherit'
  const changes = Object.fromEntries(
    Object.entries(draft).filter(([key, value]) => value !== current(key)),
  )
  const inherited = new Set(access.inherited_permissions)
  const effective = new Set(access.permissions)

  async function save() {
    setPending(true)
    setError('')
    setNotice('')
    try {
      const updated = await updateOverrides(memberId, changes)
      client.setQueryData(accessKey(String(memberId)), updated)
      setDraft({})
      setNotice('Permissions saved.')
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.permissionDenied
          ? delegationError
          : cause instanceof ApiError && cause.code === 'validation_failed'
            ? 'An allowed permission also needs its prerequisites.'
            : 'Couldn’t save permissions. Try again.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Stack spacing={4}>
      {notice && (
        <Alert severity="success" role="status">
          {notice}
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      <TableContainer
        sx={{ border: 1, borderColor: 'divider', borderRadius: '10px' }}
      >
        <Table
          size="small"
          aria-label="Permission access"
          sx={{ '& th, & td': { px: { xs: 2, sm: 4 }, py: 2.5 } }}
        >
          <TableHead
            sx={{ bgcolor: 'background.default', '& th': { fontWeight: 700 } }}
          >
            <TableRow>
              <TableCell scope="col">Permission</TableCell>
              <TableCell scope="col">Role</TableCell>
              <TableCell scope="col">Override</TableCell>
              <TableCell scope="col">Effective</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {groupPermissions(catalog.filter((item) => !item.admin_only)).map(
              ([group, items]) => [
                <TableRow key={group}>
                  <TableCell
                    component="th"
                    scope="colgroup"
                    colSpan={4}
                    sx={{ fontWeight: 700, bgcolor: 'background.default' }}
                  >
                    {group}
                  </TableCell>
                </TableRow>,
                ...items.map((permission) => (
                  <TableRow key={permission.key}>
                    <TableCell component="th" scope="row">
                      <Typography variant="body2" sx={{ fontWeight: 650 }}>
                        {permission.label}
                      </Typography>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ display: { xs: 'none', md: 'block' } }}
                      >
                        {permission.description}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {inherited.has(permission.key)
                          ? 'Granted'
                          : 'Not granted'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Box
                        component="select"
                        aria-label={`${permission.label} override`}
                        value={draft[permission.key] ?? current(permission.key)}
                        disabled={!editable || pending}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            [permission.key]: event.target.value as Override,
                          })
                        }
                        sx={{
                          font: 'inherit',
                          fontSize: '0.875rem',
                          py: 1.5,
                          px: 2,
                          border: 1,
                          borderColor: 'divider',
                          borderRadius: '8px',
                          bgcolor: 'background.paper',
                          color: 'text.primary',
                        }}
                      >
                        {options.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 650,
                          color: effective.has(permission.key)
                            ? 'primary.main'
                            : 'text.secondary',
                        }}
                      >
                        {effective.has(permission.key) ? 'Allowed' : 'Denied'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                )),
              ],
            )}
          </TableBody>
        </Table>
      </TableContainer>
      {editable && (
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={3}
          sx={{ justifyContent: 'flex-end' }}
        >
          {Object.keys(changes).length > 0 && (
            <Button disabled={pending} onClick={() => setDraft({})}>
              Discard changes
            </Button>
          )}
          <Button
            variant="contained"
            disabled={pending || Object.keys(changes).length === 0}
            onClick={() => void save()}
          >
            {pending ? 'Saving…' : 'Save permissions'}
          </Button>
        </Stack>
      )}
    </Stack>
  )
}

export default function PermissionOverrides({
  memberId,
  editable,
}: {
  memberId: number
  editable: boolean
}) {
  const access = useQuery({
    queryKey: accessKey(String(memberId)),
    queryFn: ({ signal }) => getAccess(String(memberId), signal),
    retry: false,
  })
  const catalog = useQuery({
    queryKey: permissionsKey,
    queryFn: ({ signal }) => listPermissions(signal),
    retry: false,
  })
  const failed = access.error ?? catalog.error

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby="individual-permissions-title"
      sx={{ p: { xs: 4, sm: 7 }, minWidth: 0 }}
    >
      <Stack spacing={4}>
        <Typography
          id="individual-permissions-title"
          component="h2"
          variant="h6"
        >
          Individual permissions
        </Typography>
        <Typography color="text.secondary">
          Allow or deny a permission for this member only. Effective access also
          requires each permission’s prerequisites.
        </Typography>
        {failed ? (
          <RequestError
            error={failed}
            onRetry={() => {
              void access.refetch()
              void catalog.refetch()
            }}
            resource="permission"
          />
        ) : !access.data || !catalog.data ? (
          <LoadingState label="Loading permissions…" />
        ) : !access.data.role ? (
          <Typography>
            Assign a role before adjusting individual permissions.
          </Typography>
        ) : access.data.role.protected ? (
          <Alert severity="info">
            Administrators always have every permission. Individual overrides
            don’t apply.
          </Alert>
        ) : (
          <OverrideTable
            memberId={memberId}
            access={access.data}
            catalog={catalog.data}
            editable={editable}
          />
        )}
      </Stack>
    </Paper>
  )
}
