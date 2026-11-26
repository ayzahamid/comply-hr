import { Chip } from '@mui/material'
import { memberStatusLabels, type MemberStatus } from './api'

const colors = {
  active: { bgcolor: '#E5EFE4', color: '#23563A' },
  pending_verification: { bgcolor: '#F5EDD3', color: '#654C16' },
  inactive: { bgcolor: '#E8EBE8', color: '#39483F' },
}

export default function MemberStatusChip({ status }: { status: MemberStatus }) {
  return (
    <Chip
      size="small"
      label={memberStatusLabels[status]}
      sx={{ ...colors[status], fontWeight: 650 }}
    />
  )
}
