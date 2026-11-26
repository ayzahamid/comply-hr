class Roles::SaveService < ApplicationService
  def call(actor:, permission_keys:, role_id: nil, name: nil)
    reject_input! unless permission_keys.is_a?(Array) && permission_keys.all?(String)
    reject_input! if role_id.nil? && !name.is_a?(String)

    Authorization::AccessChangeService.call(actor: actor, permission: "roles.manage") do |organization, delegation|
      role = role_id ? organization.roles.find(role_id) : organization.roles.new(name: name)
      raise Pundit::NotAuthorizedError if role.protected_admin?

      delegation.require_assignable_keys!(permission_keys)
      keys = permission_keys.to_set
      unless permission_keys.length == keys.size && Authorization::Catalog.effective_keys(keys) == keys
        raise Authorization::ChangeError.new("validation_failed", "Choose unique permissions and include their prerequisites.")
      end

      permissions = Permission.where(scope: "organization", key: keys.to_a).to_a
      unless permissions.size == keys.size
        raise Authorization::ChangeError.new("validation_failed", "Choose permissions from the supported catalog.")
      end

      original_keys = Authorization::OrganizationGrants.role_keys(role)
      role.save!
      replace_grants(role, permissions, delegation)
      action = role_id ? "roles.updated" : "roles.created"
      metadata = role_id ? { before: original_keys.sort, after: keys.sort } : { after: keys.sort }
      Audit::RecordService.call(action: action, resource: role, organization: organization,
        actor: delegation.actor, metadata: metadata)
      role
    end
  end

  private

  def replace_grants(role, permissions, delegation)
    original_keys = Authorization::OrganizationGrants.role_keys(role)
    delegation.require_keys!(original_keys ^ permissions.map(&:key).to_set)

    members = role.users.where(organization_id: role.organization_id).includes(:permission_overrides)
    before = members.to_h do |user|
      user.role = role
      [ user, Authorization::OrganizationGrants.new(user).keys ]
    end
    role.permissions = permissions
    before.each do |user, keys|
      delegation.verify_transition!(user, keys, Authorization::OrganizationGrants.new(user).keys)
    end
  end
end
