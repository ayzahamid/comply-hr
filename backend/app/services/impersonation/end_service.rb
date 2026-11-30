class Impersonation::EndService < ApplicationService
  REASONS = %w[exit logout expired target_ineligible session_ended].freeze

  # Clearing the fields only where they are still set makes the end a one-time transition, so concurrent
  # requests record it once. Returns whether this call ended the impersonation.
  def call(session:, reason:, revoke: false)
    raise ArgumentError, "Unknown impersonation end reason" unless REASONS.include?(reason)
    return false unless session.impersonating?

    target = session.impersonated_user
    now = Time.current
    changes = { impersonated_user_id: nil, impersonation_started_at: nil, impersonation_expires_at: nil,
      impersonation_reason: nil }
    changes[:revoked_at] = now if revoke

    ended = Session.transaction(requires_new: true) do
      next false unless Session.where(id: session.id, impersonated_user_id: target.id)
        .update_all(changes.merge(updated_at: now)) == 1

      Audit::RecordService.call(action: "platform.impersonation_ended", resource: target,
        organization: target.organization, actor: session.user, effective_user: target, metadata: { reason: reason })
      true
    end
    # Either this call or a concurrent one cleared the row, so the in-memory session follows it.
    applied = ended ? changes : changes.except(:revoked_at)
    session.assign_attributes(applied)
    session.clear_attribute_changes(applied.keys)
    ended
  end
end
