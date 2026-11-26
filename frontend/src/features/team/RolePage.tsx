import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  Link,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { zodResolver } from '../../app/forms'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import LabeledField from '../authentication/LabeledField'
import { hasPermission } from '../authentication/permissions'
import {
  createRole,
  delegationError,
  deleteRole,
  getRole,
  groupPermissions,
  listPermissions,
  permissionsKey,
  roleKey,
  rolesKey,
  roleType,
  updateRole,
  type Permission,
  type Role,
} from './api'

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a role name.')
    .max(100, 'Use 100 characters or fewer.'),
})

function failure(cause: unknown) {
  if (cause instanceof ApiError && cause.permissionDenied)
    return delegationError
  if (cause instanceof ApiError && cause.code === 'role_in_use')
    return 'Roles with members or outstanding invitations can’t be deleted.'
  if (cause instanceof ApiError && cause.code === 'validation_failed')
    return 'Check the role name and permissions. Role names must be unique in your organization.'
  return 'Couldn’t save the role. Try again.'
}

// Presentation helper only. Rails validates every submitted grant and its prerequisites.
function withPrerequisites(key: string, catalog: Map<string, Permission>) {
  const keys = new Set([key])
  for (const prerequisite of catalog.get(key)?.prerequisites ?? [])
    for (const nested of withPrerequisites(prerequisite, catalog))
      keys.add(nested)
  return keys
}

function PermissionChecklist({
  permissions,
  selected,
  disabled,
  onToggle,
}: {
  permissions: Permission[]
  selected: Set<string>
  disabled: boolean
  onToggle: (key: string, checked: boolean) => void
}) {
  return (
    <Stack spacing={6}>
      {groupPermissions(permissions).map(([group, items]) => (
        <Box
          key={group}
          component="fieldset"
          sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}
        >
          <Typography
            component="legend"
            variant="subtitle1"
            sx={{ p: 0, mb: 2, fontWeight: 700 }}
          >
            {group}
          </Typography>
          <Stack
            sx={{
              border: 1,
              borderColor: 'divider',
              borderRadius: '10px',
              '& > * + *': { borderTop: 1, borderColor: 'divider' },
            }}
          >
            {items.map((permission) => (
              <FormControlLabel
                key={permission.key}
                disabled={disabled}
                sx={{ m: 0, px: 3, py: 2, alignItems: 'flex-start' }}
                control={
                  <Checkbox
                    checked={selected.has(permission.key)}
                    onChange={(event) =>
                      onToggle(permission.key, event.target.checked)
                    }
                    sx={{ mt: -0.5 }}
                  />
                }
                label={
                  <Stack spacing={0.5} sx={{ py: 1 }}>
                    <Typography sx={{ fontWeight: 650 }}>
                      {permission.label}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {permission.description}
                    </Typography>
                  </Stack>
                }
              />
            ))}
          </Stack>
        </Box>
      ))}
    </Stack>
  )
}

function RoleEditor({
  role,
  catalog,
  canManage,
}: {
  role?: Role
  catalog: Permission[]
  canManage: boolean
}) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const notice = (useLocation().state as { notice?: string } | null)?.notice
  const editable = canManage && !role?.protected
  const visible = role?.protected
    ? catalog
    : catalog.filter((permission) => !permission.admin_only)
  const byKey = new Map(
    catalog.map((permission) => [permission.key, permission]),
  )
  const [selected, setSelected] = useState(
    () => new Set(role?.permission_keys ?? []),
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(notice ?? '')
  const [deleting, setDeleting] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '' },
  })

  function toggle(key: string, checked: boolean) {
    const next = new Set(selected)
    if (checked) {
      for (const required of withPrerequisites(key, byKey)) next.add(required)
    } else {
      for (const candidate of next)
        if (withPrerequisites(candidate, byKey).has(key)) next.delete(candidate)
    }
    setSelected(next)
  }

  const keys = visible
    .map((permission) => permission.key)
    .filter((key) => selected.has(key))

  async function save(name?: string) {
    setPending(true)
    setError('')
    setSaved('')
    try {
      if (role) {
        client.setQueryData(
          roleKey(String(role.id)),
          await updateRole(role.id, keys),
        )
        setSaved('Role saved.')
      } else {
        const created = await createRole(name!, keys)
        await navigate(`/roles/${created.id}`, {
          replace: true,
          state: { notice: 'Role created.' },
        })
      }
      void client.invalidateQueries({ queryKey: rolesKey })
    } catch (cause) {
      setError(failure(cause))
      if (cause instanceof ApiError && cause.permissionDenied)
        void client.invalidateQueries({ queryKey: ['session'] })
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    if (!role) return
    setPending(true)
    setError('')
    try {
      await deleteRole(role.id)
      void client.invalidateQueries({ queryKey: rolesKey })
      await navigate('/roles', {
        replace: true,
        state: { notice: `${role.name} deleted.` },
      })
    } catch (cause) {
      setError(failure(cause))
    } finally {
      setPending(false)
    }
  }

  return (
    <Box
      component="form"
      noValidate
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault()
        if (role) void save()
        else void handleSubmit(({ name }) => save(name))(event)
      }}
    >
      <Stack spacing={6}>
        {saved && (
          <Alert severity="success" role="status">
            {saved}
          </Alert>
        )}
        {error && !deleting && <Alert severity="error">{error}</Alert>}
        {role?.protected && (
          <Alert severity="info">
            {role.name} always has every permission and cannot be edited.
          </Alert>
        )}
        <Paper variant="outlined" sx={{ p: { xs: 5, sm: 7 } }}>
          <Stack spacing={6}>
            {!role && (
              <LabeledField
                id="role-name"
                label="Role name"
                field={register('name')}
                errorMessage={errors.name?.message}
                helperText="For example, Payroll reviewer."
                autoComplete="off"
              />
            )}
            <Stack spacing={2}>
              <Typography component="h2" variant="h6">
                Permissions
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Selecting a permission also selects what it depends on. Team
                invitation, team management, and role management stay with
                administrators.
              </Typography>
            </Stack>
            <PermissionChecklist
              permissions={visible}
              selected={
                role?.protected ? new Set(role.permission_keys) : selected
              }
              disabled={!editable || pending}
              onToggle={toggle}
            />
          </Stack>
        </Paper>
        {editable && (
          <Stack
            direction={{ xs: 'column-reverse', sm: 'row' }}
            spacing={3}
            sx={{ justifyContent: 'space-between' }}
          >
            {role && !role.built_in ? (
              <Button
                color="error"
                variant="outlined"
                disabled={pending}
                onClick={() => {
                  setError('')
                  setDeleting(true)
                }}
              >
                Delete role
              </Button>
            ) : (
              <span />
            )}
            <Button variant="contained" type="submit" disabled={pending}>
              {pending ? 'Saving…' : role ? 'Save changes' : 'Create role'}
            </Button>
          </Stack>
        )}
      </Stack>
      {deleting && role && (
        <Dialog
          open
          onClose={() => {
            if (!pending) setDeleting(false)
          }}
          aria-labelledby="delete-role-title"
          aria-describedby="delete-role-description"
          fullWidth
          maxWidth="xs"
        >
          <DialogTitle id="delete-role-title">Delete role</DialogTitle>
          <DialogContent>
            <Stack spacing={4}>
              <DialogContentText id="delete-role-description">
                <strong>{role.name}</strong> will be removed. Only roles with no
                members or outstanding invitations can be deleted.
              </DialogContentText>
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 5, pb: 5, flexWrap: 'wrap', gap: 2 }}>
            <Button
              autoFocus
              disabled={pending}
              onClick={() => setDeleting(false)}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              color="error"
              disabled={pending}
              onClick={() => void remove()}
            >
              {pending ? 'Deleting…' : 'Delete role'}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Box>
  )
}

export default function RolePage({
  user,
  creating = false,
}: {
  user: AuthenticatedUser
  creating?: boolean
}) {
  const id = useParams().id ?? ''
  const canManage = hasPermission(user, 'roles.manage')
  const catalog = useQuery({
    queryKey: permissionsKey,
    queryFn: ({ signal }) => listPermissions(signal),
    retry: false,
  })
  const role = useQuery({
    queryKey: roleKey(id),
    queryFn: ({ signal }) => getRole(id, signal),
    enabled: !creating,
    retry: false,
  })
  const back = (
    <Link
      component={RouterLink}
      to="/roles"
      sx={{ alignSelf: 'flex-start', fontWeight: 650 }}
    >
      Back to roles
    </Link>
  )
  const failed = catalog.error ?? role.error
  const loading = catalog.isPending || (!creating && role.isPending)

  return (
    <Stack spacing={6}>
      {back}
      {failed ? (
        <RequestError
          error={failed}
          onRetry={() => {
            void catalog.refetch()
            if (!creating) void role.refetch()
          }}
          resource="role"
        />
      ) : loading ? (
        <Typography role="status">Loading role…</Typography>
      ) : (
        <>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={3}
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
              {creating ? 'Create role' : role.data!.name}
            </Typography>
            {!creating && (
              <Typography color="text.secondary" sx={{ fontWeight: 650 }}>
                {roleType(role.data!)} role
              </Typography>
            )}
          </Stack>
          <RoleEditor
            key={creating ? 'new' : id}
            role={creating ? undefined : role.data}
            catalog={catalog.data!}
            canManage={canManage}
          />
        </>
      )}
    </Stack>
  )
}
