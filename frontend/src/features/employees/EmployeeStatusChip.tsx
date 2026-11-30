import StatusBadge from '../../app/StatusBadge'
import { employmentStatusLabels, type EmploymentStatus } from './api'

const tones = {
  active: 'success',
  inactive: 'neutral',
  terminated: 'danger',
} as const

export default function EmployeeStatusChip({
  status,
}: {
  status: EmploymentStatus
}) {
  return (
    <StatusBadge tone={tones[status]} label={employmentStatusLabels[status]} />
  )
}
