import {
  Alert,
  Box,
  Button,
  Chip,
  Link,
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
import { useQuery } from '@tanstack/react-query'
import { Link as RouterLink, useLocation } from 'react-router-dom'
import RequestError from '../../app/RequestError'
import type { AuthenticatedUser } from '../authentication/api'
import { hasPermission } from '../authentication/permissions'
import { listRoles, roleType, rolesKey } from './api'

export default function RolesPage({ user }: { user: AuthenticatedUser }) {
  const notice = (useLocation().state as { notice?: string } | null)?.notice
  const query = useQuery({
    queryKey: rolesKey,
    queryFn: ({ signal }) => listRoles(signal),
    retry: false,
  })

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
            Roles
          </Typography>
          <Typography color="text.secondary">
            Roles set the default permissions for each team member.
          </Typography>
        </Stack>
        {hasPermission(user, 'roles.manage') && (
          <Button
            component={RouterLink}
            to="/roles/new"
            variant="contained"
            sx={{ flexShrink: 0 }}
          >
            Create role
          </Button>
        )}
      </Stack>
      {notice && (
        <Alert severity="success" role="status">
          {notice}
        </Alert>
      )}
      <Paper variant="outlined" sx={{ minWidth: 0, overflow: 'hidden' }}>
        {query.isPending && (
          <Typography sx={{ p: 6 }} role="status">
            Loading roles…
          </Typography>
        )}
        {query.isError && (
          <Box sx={{ p: 6 }}>
            <RequestError
              error={query.error}
              onRetry={() => void query.refetch()}
              loading={query.isFetching}
              resource="role"
            />
          </Box>
        )}
        {query.data && (
          <TableContainer>
            <Table
              aria-label="Roles"
              sx={{ '& th, & td': { px: { xs: 3, sm: 5 } } }}
            >
              <TableHead
                sx={{
                  bgcolor: 'background.default',
                  '& th': { fontWeight: 700 },
                }}
              >
                <TableRow>
                  <TableCell scope="col">Role</TableCell>
                  <TableCell scope="col">Type</TableCell>
                  <TableCell scope="col" align="right">
                    Permissions
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {query.data.map((role) => (
                  <TableRow key={role.id} hover>
                    <TableCell
                      component="th"
                      scope="row"
                      sx={{ overflowWrap: 'anywhere' }}
                    >
                      <Link
                        component={RouterLink}
                        to={`/roles/${role.id}`}
                        underline="hover"
                        sx={{ fontWeight: 700 }}
                      >
                        {role.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={roleType(role)}
                        variant={role.built_in ? 'filled' : 'outlined'}
                        sx={{ fontWeight: 650 }}
                      />
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {role.permission_keys.length}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Stack>
  )
}
