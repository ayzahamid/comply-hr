import { Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import AuthFrame from '../authentication/AuthFrame'

export default function OnboardingNotice({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <AuthFrame>
      <Stack spacing={5} sx={{ alignItems: 'flex-start' }}>
        <Typography component="h1" variant="h1">
          {title}
        </Typography>
        {description && (
          <Typography color="text.secondary">{description}</Typography>
        )}
        {children}
      </Stack>
    </AuthFrame>
  )
}
