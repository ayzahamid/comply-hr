import { Chip } from '@mui/material'
import { statusLabels, type OrganizationStatus as Status } from './api'

const colors = {
  pending: { bgcolor: '#F5EDD3', color: '#654C16' },
  active: { bgcolor: '#E5EFE4', color: '#23563A' },
  rejected: { bgcolor: '#F5E6E3', color: '#87332D' },
  suspended: { bgcolor: '#E8EBE8', color: '#39483F' },
}

export default function OrganizationStatus({ status }: { status: Status }) {
  return (
    <Chip
      size="small"
      label={statusLabels[status]}
      sx={{ ...colors[status], fontWeight: 650 }}
    />
  )
}
