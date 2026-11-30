import StatusBadge from '../../app/StatusBadge'
import { memberStatusLabels, type MemberStatus } from './api'

const tones = {
  active: 'success',
  pending_verification: 'warning',
  inactive: 'neutral',
} as const

export default function MemberStatusChip({ status }: { status: MemberStatus }) {
  return <StatusBadge tone={tones[status]} label={memberStatusLabels[status]} />
}
