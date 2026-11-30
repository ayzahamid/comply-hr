import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import {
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
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import PaginationBar from '../../app/PaginationBar'
import RequestError from '../../app/RequestError'
import MemberStatusChip from '../team/MemberStatusChip'
import type { AuthenticatedUser } from '../authentication/api'
import {
  listOrganizationMembers,
  membersKey,
  type OrganizationDetails,
  type OrganizationMember,
} from './api'
import ViewAsDialog from './ViewAsDialog'

const wideCell = { display: { xs: 'none', md: 'table-cell' } } as const

export default function OrganizationMembers({
  id,
  organization,
  onImpersonate,
}: {
  id: string
  organization: OrganizationDetails
  // Present only when the platform user may start impersonation.
  onImpersonate?: (user: AuthenticatedUser) => Promise<void>
}) {
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState<OrganizationMember>()
  // The server enforces the same rule. This only hides the action where it would be refused.
  const canViewAs = (member: OrganizationMember) =>
    Boolean(onImpersonate) &&
    organization.status === 'active' &&
    member.status === 'active' &&
    member.verified
  const query = useQuery({
    queryKey: [...membersKey(id), page],
    queryFn: ({ signal }) => listOrganizationMembers(id, page, signal),
    retry: false,
  })

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby="organization-members-title"
      sx={{ minWidth: 0, overflow: 'hidden' }}
    >
      <Stack spacing={1} sx={{ p: { xs: 5, sm: 7 }, pb: { xs: 3, sm: 4 } }}>
        <Typography id="organization-members-title" component="h2" variant="h6">
          Team members
        </Typography>
        <Typography variant="body2" color="text.secondary">
          People who can sign in to this organization. Employee records and
          salaries are not shown here.
        </Typography>
      </Stack>
      {query.isPending && (
        <Typography role="status" sx={{ px: { xs: 5, sm: 7 }, pb: 5 }}>
          Loading team members…
        </Typography>
      )}
      {query.isError && (
        <Box sx={{ px: { xs: 5, sm: 7 }, pb: 5 }}>
          <RequestError
            error={query.error}
            onRetry={() => void query.refetch()}
            resource="team member"
          />
        </Box>
      )}
      {query.data && (
        <>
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
                  <TableCell scope="col">Role</TableCell>
                  <TableCell scope="col">Status</TableCell>
                  {onImpersonate && (
                    <TableCell scope="col" align="right">
                      Actions
                    </TableCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {query.data.data.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell
                      component="th"
                      scope="row"
                      sx={{ overflowWrap: 'anywhere', fontWeight: 650 }}
                    >
                      {member.first_name} {member.last_name}
                    </TableCell>
                    <TableCell sx={{ ...wideCell, overflowWrap: 'anywhere' }}>
                      {member.email_address}
                    </TableCell>
                    <TableCell>{member.role?.name ?? 'No role'}</TableCell>
                    <TableCell>
                      <MemberStatusChip status={member.status} />
                    </TableCell>
                    {onImpersonate && (
                      <TableCell align="right">
                        {canViewAs(member) && (
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={
                              <VisibilityOutlined sx={{ fontSize: 16 }} />
                            }
                            aria-label={`View as ${member.first_name} ${member.last_name}`}
                            onClick={() => setViewing(member)}
                          >
                            View as
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <PaginationBar
            meta={query.data.meta}
            noun={['member', 'members']}
            onPage={setPage}
          />
        </>
      )}
      {viewing && onImpersonate && (
        <ViewAsDialog
          member={viewing}
          organizationName={organization.name}
          reasons={organization.impersonation_reasons}
          onClose={() => setViewing(undefined)}
          onStarted={onImpersonate}
        />
      )}
    </Paper>
  )
}
