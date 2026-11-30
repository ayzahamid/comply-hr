import { Avatar, Box, Paper, Stack, Typography } from '@mui/material'
import type { AuthenticatedUser } from './api'
import { brand } from '../../app/theme'

export default function AccountPage({ user }: { user: AuthenticatedUser }) {
  const accessDetails =
    user.account_scope === 'organization'
      ? [
          { label: 'Organization', value: user.organization.name },
          { label: 'Role', value: user.role?.name ?? 'No role assigned' },
        ]
      : [{ label: 'Access', value: 'Platform administrator' }]

  return (
    <Stack spacing={8} sx={{ maxWidth: 760 }}>
      <Typography component="h1" variant="h1">
        Your account
      </Typography>
      <Paper
        variant="outlined"
        sx={{ overflow: 'hidden', overflowWrap: 'anywhere' }}
      >
        <Stack
          direction="row"
          spacing={4}
          sx={{
            alignItems: 'center',
            bgcolor: brand.subtle,
            p: { xs: 5, sm: 7 },
          }}
        >
          <Avatar
            aria-hidden="true"
            sx={{
              width: 48,
              height: 48,
              fontSize: '1rem',
              fontWeight: 650,
            }}
          >
            {Array.from(user.first_name)[0]}
            {Array.from(user.last_name)[0]}
          </Avatar>
          <Typography variant="h6" component="p">
            {user.first_name} {user.last_name}
          </Typography>
        </Stack>
        <Box component="dl" sx={{ m: 0 }}>
          {[
            { label: 'Work email', value: user.email_address },
            ...accessDetails,
          ].map(({ label, value }) => (
            <Box
              key={label}
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 2fr' },
                gap: 1,
                borderTop: 1,
                borderColor: 'divider',
                px: { xs: 5, sm: 7 },
                py: 4,
              }}
            >
              <Typography component="dt" variant="body2" color="text.secondary">
                {label}
              </Typography>
              <Typography
                component="dd"
                variant="body2"
                sx={{ m: 0, fontWeight: 500 }}
              >
                {value}
              </Typography>
            </Box>
          ))}
        </Box>
      </Paper>
    </Stack>
  )
}
