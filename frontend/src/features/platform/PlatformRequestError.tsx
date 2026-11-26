import { Alert, Button, Stack } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { ApiError } from '../../app/api'

export default function PlatformRequestError({
  error,
  onRetry,
  loading = false,
}: {
  error: Error
  onRetry: () => void
  loading?: boolean
}) {
  const client = useQueryClient()
  const denied = error instanceof ApiError && error.permissionDenied
  const expired = error instanceof ApiError && error.status === 401
  const missing = error instanceof ApiError && error.status === 404

  useEffect(() => {
    if (denied || expired)
      void client.invalidateQueries({ queryKey: ['session'] })
  }, [client, denied, expired])

  return (
    <Stack spacing={4} sx={{ alignItems: 'flex-start' }}>
      <Alert severity="error">
        {denied
          ? 'You don’t have permission to view this page.'
          : expired
            ? 'Your session has expired.'
            : missing
              ? 'This organization could not be found.'
              : 'Couldn’t load organization data. Try again.'}
      </Alert>
      {!denied && !expired && !missing && (
        <Button variant="outlined" onClick={onRetry} disabled={loading}>
          Try again
        </Button>
      )}
    </Stack>
  )
}
