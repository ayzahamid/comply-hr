class UserPermissions::UpdateService < ApplicationService
  EFFECTS = %w[allow deny inherit].freeze

  def call(actor:, user_id:, overrides:)
    reject_input! unless overrides.is_a?(Hash) && overrides.present?

    Authorization::AccessChangeService.call(actor: actor, permission: "roles.manage") do |organization, delegation|
      target = User.find_by!(id: user_id, organization_id: organization.id, account_scope: "organization")
      delegation.forbid_self!(target)
      raise Pundit::NotAuthorizedError if target.role&.protected_admin?

      delegation.require_assignable_keys!(overrides.keys)
      permissions = Permission.where(scope: "organization", key: overrides.keys).index_by(&:key)
      unless permissions.size == overrides.size && overrides.values.all? { |effect| EFFECTS.include?(effect) }
        raise Authorization::ChangeError.new("validation_failed", "Choose allow, deny, or inherit for each permission.")
      end

      before = Authorization::OrganizationGrants.new(target).keys
      previous_overrides = apply_overrides(target, overrides, permissions)
      after = Authorization::OrganizationGrants.new(target).keys
      unless overrides.all? { |key, effect| effect != "allow" || after.include?(key) }
        raise Authorization::ChangeError.new("validation_failed", "Assign a role and include the prerequisites for explicit allowances.")
      end

      delegation.verify_transition!(target, before, after)
      Audit::RecordService.call(action: "users.overrides_updated", resource: target, organization: organization,
        actor: delegation.actor, metadata: { before: previous_overrides, after: overrides })
      target
    end
  end

  private

  def apply_overrides(target, overrides, permissions)
    existing = target.permission_overrides.index_by { |override| override.permission.key }
    previous = overrides.keys.index_with { |key| existing[key]&.effect || "inherit" }
    overrides.each do |key, effect|
      if effect == "inherit"
        existing[key]&.destroy!
      else
        override = existing[key] || target.permission_overrides.build(permission: permissions.fetch(key))
        override.update!(effect: effect)
      end
    end
    target.permission_overrides.reload
    previous
  end
end
