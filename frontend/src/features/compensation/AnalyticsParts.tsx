import { Box, Paper, Stack, Typography } from '@mui/material'
import { useId, type ReactNode } from 'react'
import { brand } from '../../app/theme'
import { growMotion } from './presentation'

export function MetricTile({
  label,
  value,
  note,
  icon,
}: {
  label: string
  value: ReactNode
  note?: string
  icon?: ReactNode
}) {
  const id = useId()
  return (
    <Paper
      variant="outlined"
      role="group"
      aria-labelledby={id}
      sx={{ p: 5, minWidth: 0 }}
    >
      <Stack
        direction="row"
        spacing={3}
        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Typography
          id={id}
          variant="body2"
          color="text.secondary"
          sx={{ fontWeight: 500 }}
        >
          {label}
        </Typography>
        {icon && (
          <Box
            aria-hidden
            sx={{
              display: 'grid',
              placeItems: 'center',
              width: 32,
              height: 32,
              flexShrink: 0,
              borderRadius: '8px',
              bgcolor: brand.primarySoft,
              color: 'primary.main',
              '& .MuiSvgIcon-root': { fontSize: 18 },
            }}
          >
            {icon}
          </Box>
        )}
      </Stack>
      <Typography
        sx={{
          mt: 2,
          fontSize: { xs: '1.375rem', sm: '1.625rem' },
          fontWeight: 650,
          lineHeight: 1.2,
          letterSpacing: '-0.02em',
          fontVariantNumeric: 'tabular-nums',
          overflowWrap: 'anywhere',
        }}
      >
        {value}
      </Typography>
      {note && (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          {note}
        </Typography>
      )}
    </Paper>
  )
}

export function Section({
  title,
  description,
  action,
  flush = false,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  flush?: boolean
  children: ReactNode
}) {
  return (
    <Paper
      component="section"
      variant="outlined"
      sx={{ minWidth: 0, overflow: 'hidden' }}
    >
      <Stack
        direction="row"
        spacing={3}
        sx={{
          px: { xs: 4, sm: 6 },
          py: 4,
          borderBottom: 1,
          borderColor: 'divider',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" variant="h6">
            {title}
          </Typography>
          {description && (
            <Typography variant="body2" color="text.secondary">
              {description}
            </Typography>
          )}
        </Box>
        {action}
      </Stack>
      <Stack spacing={4} sx={{ p: flush ? 0 : { xs: 4, sm: 6 } }}>
        {children}
      </Stack>
    </Paper>
  )
}

export type BarItem = {
  key: string
  label: string
  value: string
  detail?: string
  amount: number
}

export function BarList({
  label,
  items,
  empty,
}: {
  label: string
  items: BarItem[]
  empty: string
}) {
  if (items.length === 0)
    return <Typography color="text.secondary">{empty}</Typography>
  const largest = Math.max(...items.map((item) => item.amount))
  return (
    <Box
      component="ol"
      aria-label={label}
      sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 3.5 }}
    >
      {items.map((item) => (
        <Box component="li" key={item.key} sx={{ minWidth: 0 }}>
          <Stack
            direction="row"
            spacing={3}
            sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
          >
            <Typography
              component="span"
              variant="body2"
              sx={{ fontWeight: 500, minWidth: 0, overflowWrap: 'anywhere' }}
            >
              {item.label}
              {item.detail && (
                <Typography
                  component="span"
                  variant="caption"
                  color="text.secondary"
                  sx={{ ml: 2 }}
                >
                  {item.detail}
                </Typography>
              )}
            </Typography>
            <Typography
              component="span"
              variant="body2"
              sx={{
                fontVariantNumeric: 'tabular-nums',
                flexShrink: 0,
                fontWeight: 600,
              }}
            >
              {item.value}
            </Typography>
          </Stack>
          <Box
            aria-hidden
            sx={{ mt: 1.5, height: 6, borderRadius: 3, bgcolor: brand.track }}
          >
            <Box
              sx={{
                height: '100%',
                borderRadius: 3,
                bgcolor: 'primary.main',
                width: largest > 0 ? `${(item.amount / largest) * 100}%` : 0,
                minWidth: item.amount > 0 ? 4 : 0,
                ...growMotion,
              }}
            />
          </Box>
        </Box>
      ))}
    </Box>
  )
}
