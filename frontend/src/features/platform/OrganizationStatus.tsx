import StatusBadge from '../../app/StatusBadge'
import { statusLabels, type OrganizationStatus as Status } from './api'

const tones = {
  pending: 'warning',
  active: 'success',
  rejected: 'danger',
  suspended: 'neutral',
} as const

export default function OrganizationStatus({ status }: { status: Status }) {
  return <StatusBadge tone={tones[status]} label={statusLabels[status]} />
}
