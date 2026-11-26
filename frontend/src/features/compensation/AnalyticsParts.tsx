import { Box, Paper, Stack, Typography } from '@mui/material'
import { useId, type ReactNode } from 'react'
import { brand } from '../../app/theme'
import { growMotion } from './presentation'

export function MetricTile({
  label,
  value,
  note,
}: {
  label: string
  value: ReactNode
  note?: string
}) {
  const id = useId()
  return (
    <Paper
      variant="outlined"
      role="group"
      aria-labelledby={id}
      sx={{ p: { xs: 4, sm: 5 }, minWidth: 0 }}
    >
      <Typography id={id} variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography
        sx={{
          mt: 1,
          fontSize: { xs: '1.25rem', sm: '1.5rem' },
          fontWeight: 700,
          lineHeight: 1.25,
          letterSpacing: '-0.02em',
          fontVariantNumeric: 'tabular-nums',
          overflowWrap: 'anywhere',
        }}
      >
        {value}
      </Typography>
      {note && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {note}
        </Typography>
      )}
    </Paper>
  )
}

export function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Paper
      component="section"
      variant="outlined"
      sx={{ p: { xs: 4, sm: 6 }, minWidth: 0 }}
    >
      <Stack spacing={4}>
        <Box>
          <Typography component="h2" variant="h6">
            {title}
          </Typography>
          {description && (
            <Typography variant="body2" color="text.secondary">
              {description}
            </Typography>
          )}
        </Box>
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
      sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 3 }}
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
              sx={{ fontWeight: 650, minWidth: 0, overflowWrap: 'anywhere' }}
            >
              {item.label}
            </Typography>
            <Typography
              component="span"
              sx={{
                fontVariantNumeric: 'tabular-nums',
                flexShrink: 0,
                fontWeight: 650,
              }}
            >
              {item.value}
            </Typography>
          </Stack>
          {item.detail && (
            <Typography
              component="span"
              variant="body2"
              color="text.secondary"
              sx={{ display: 'block' }}
            >
              {item.detail}
            </Typography>
          )}
          <Box
            aria-hidden
            sx={{ mt: 1, height: 6, borderRadius: 3, bgcolor: brand.sage }}
          >
            <Box
              sx={{
                height: '100%',
                borderRadius: 3,
                bgcolor: brand.forest,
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
