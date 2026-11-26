import { Chip } from '@mui/material'
import { employmentStatusLabels, type EmploymentStatus } from './api'

const colors = {
  active: { bgcolor: '#E5EFE4', color: '#23563A' },
  inactive: { bgcolor: '#E8EBE8', color: '#39483F' },
  terminated: { bgcolor: '#F6E4E1', color: '#7D2A23' },
}

export default function EmployeeStatusChip({
  status,
}: {
  status: EmploymentStatus
}) {
  return (
    <Chip
      size="small"
      label={employmentStatusLabels[status]}
      sx={{ ...colors[status], fontWeight: 650 }}
    />
  )
}
