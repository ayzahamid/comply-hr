import {
  Box,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { brand } from '../../app/theme'
import type { CompensationReport } from './api'
import { growMotion, moneyFormat, plural } from './presentation'

export default function SalaryDistribution({
  report,
}: {
  report: CompensationReport
}) {
  const buckets = report.distribution
  if (buckets.length === 0)
    return (
      <Typography color="text.secondary">
        No distribution is available for this selection.
      </Typography>
    )
  const money = moneyFormat(report.currency)
  const compact = moneyFormat(report.currency, true)
  const largest = Math.max(...buckets.map((bucket) => bucket.count))
  const range = (index: number) => {
    const bucket = buckets[index]
    const last = index === buckets.length - 1
    return `${money(bucket.lower)} to ${last ? '' : 'under '}${money(bucket.upper)}`
  }

  return (
    <Stack spacing={5}>
      <Box
        role="img"
        aria-label={`Histogram of ${plural(report.employee_count, 'employee')} across ${plural(buckets.length, 'salary range')}. The table below lists each range and count.`}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: { xs: 1, sm: 2 },
            height: 168,
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          {buckets.map((bucket, index) => (
            <Stack
              key={bucket.lower}
              aria-hidden
              title={`${range(index)}: ${plural(bucket.count, 'employee')}`}
              sx={{
                flex: '1 1 0',
                minWidth: 0,
                height: '100%',
                justifyContent: 'flex-end',
                alignItems: 'stretch',
              }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  textAlign: 'center',
                  mb: 1,
                  fontSize: { xs: '0.6875rem', sm: '0.75rem' },
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {bucket.count.toLocaleString()}
              </Typography>
              <Box
                sx={{
                  height: `${largest > 0 ? (bucket.count / largest) * 136 : 0}px`,
                  minHeight: bucket.count > 0 ? 3 : 0,
                  background: `linear-gradient(180deg, #5A73E3 0%, ${brand.primary} 100%)`,
                  borderRadius: '6px 6px 0 0',
                  opacity: 0.92,
                  ...growMotion,
                }}
              />
            </Stack>
          ))}
        </Box>
        <Stack
          direction="row"
          aria-hidden
          sx={{ justifyContent: 'space-between', mt: 1 }}
        >
          <Typography variant="body2" color="text.secondary">
            {compact(buckets[0].lower)}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {compact(buckets[buckets.length - 1].upper)}
          </Typography>
        </Stack>
      </Box>
      <TableContainer>
        <Table size="small" aria-label="Salary distribution">
          <TableHead>
            <TableRow>
              <TableCell scope="col">Salary range</TableCell>
              <TableCell scope="col" align="right">
                Employees
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {buckets.map((bucket, index) => (
              <TableRow key={bucket.lower}>
                <TableCell
                  component="th"
                  scope="row"
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {range(index)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {bucket.count.toLocaleString()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  )
}
