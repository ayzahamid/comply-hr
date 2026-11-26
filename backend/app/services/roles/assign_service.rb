class Roles::AssignService < ApplicationService
  def call(actor:, user_id:, role_id:, confirm_administrator_change: false)
    reject_input! unless role_id.is_a?(Integer) && role_id.positive?
    reject_input! unless [ true, false ].include?(confirm_administrator_change)

    Authorization::AccessChangeService.call(actor: actor, permission: "users.manage") do |organization, delegation|
      target = User.find_by!(id: user_id, organization_id: organization.id, account_scope: "organization")
      role = organization.roles.find(role_id)
      delegation.forbid_self!(target)
      delegation.require_keys!(Authorization::OrganizationGrants.role_keys(role))
      confirm_administrator_change!(target, role, confirm_administrator_change)

      previous_role_id = target.role_id
      before = Authorization::OrganizationGrants.new(target).keys
      target.permission_overrides.destroy_all if role.protected_admin?
      target.update!(role: role)
      delegation.verify_transition!(target, before, Authorization::OrganizationGrants.new(target).keys)
      Audit::RecordService.call(action: "users.role_assigned", resource: target, organization: organization,
        actor: delegation.actor, metadata: { before: previous_role_id, after: role.id })
      target
    end
  end

  private

  def confirm_administrator_change!(target, role, confirmed)
    return if target.role_id == role.id
    return unless role.protected_admin? || target.role&.protected_admin?

    unless confirmed == true
      raise Authorization::ChangeError.new("confirmation_required", "Confirm the change to administrator access.")
    end
    if role.protected_admin? && !(target.active? && target.verified_at?)
      raise Authorization::ChangeError.new("administrator_ineligible", "Choose an active, verified account.")
    end
  end
end
