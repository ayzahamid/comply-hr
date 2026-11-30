import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import { Box, Button, Stack, Typography } from '@mui/material'
import { tones } from '../../app/theme'
import { useEffect, useState } from 'react'
import type {
  AuthenticatedUser,
  ImpersonationState,
} from '../authentication/api'

const endTime = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
// The server ends the view at its expiry. Checking just after it avoids reading a still-active session.
const expiryGrace = 1000

export default function ImpersonationBanner({
  user,
  impersonation,
  onExit,
  onExpired,
}: {
  user: AuthenticatedUser & { account_scope: 'organization' }
  impersonation: ImpersonationState
  onExit: () => Promise<void>
  onExpired: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const { expires_at } = impersonation

  useEffect(() => {
    const delay = Math.max(Date.parse(expires_at) - Date.now(), 0) + expiryGrace
    const timer = setTimeout(onExpired, delay)
    return () => clearTimeout(timer)
  }, [expires_at, onExpired])

  async function exit() {
    setError(false)
    setPending(true)
    try {
      await onExit()
    } catch {
      setError(true)
      setPending(false)
    }
  }

  return (
    <Box
      component="section"
      aria-label="View as"
      sx={{
        gridColumn: '1 / -1',
        ...tones.warning,
        borderBottom: 1,
        px: { xs: 4, sm: 6, lg: 8 },
        py: 2.5,
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={3}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
        }}
      >
        <Stack direction="row" spacing={2.5} sx={{ alignItems: 'center' }}>
          <VisibilityOutlined aria-hidden sx={{ fontSize: 20 }} />
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            Viewing as{' '}
            <strong>
              {user.first_name} {user.last_name}
            </strong>{' '}
            ({user.role?.name ?? 'No role'}) at {user.organization.name} ·
            read-only · ends {endTime.format(new Date(expires_at))}
          </Typography>
        </Stack>
        <Button
          variant="outlined"
          size="small"
          onClick={() => void exit()}
          disabled={pending}
          sx={{ flexShrink: 0 }}
        >
          {pending ? 'Exiting…' : 'Exit'}
        </Button>
      </Stack>
      {error && (
        <Typography role="alert" variant="body2" sx={{ mt: 2 }}>
          Couldn’t exit. Try again.
        </Typography>
      )}
    </Box>
  )
}
