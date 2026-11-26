class Users::ChangeStatusService < ApplicationService
  STATUSES = %w[active inactive].freeze

  def call(actor:, user_id:, status:)
    reject_input! unless STATUSES.include?(status)

    Authorization::AccessChangeService.call(actor: actor, permission: "users.manage") do |organization, delegation|
      target = organization.users.lock.find_by!(id: user_id, account_scope: "organization")
      delegation.forbid_self!(target)
      deactivate = status == "inactive"
      unless deactivate ? !target.inactive? : target.inactive?
        raise Authorization::ChangeError.new("invalid_transition", "The account status changed. Refresh and try again.")
      end

      target.organization = organization
      before_status = target.status
      before = Authorization::ResolvePermissionsService.call(user: target)
      # Reactivation restores the verification state. Revoked sessions stay revoked, so the member signs in again.
      target.update!(status: deactivate ? "inactive" : (target.verified_at? ? "active" : "pending_verification"))
      Authentication::RevokeSessionsService.call(scope: target.sessions) if deactivate
      delegation.verify_transition!(target, before, Authorization::ResolvePermissionsService.call(user: target))
      Audit::RecordService.call(action: deactivate ? "users.deactivated" : "users.reactivated", resource: target,
        organization: organization, actor: delegation.actor, metadata: { before: before_status, after: target.status })
      target
    end
  end
end
